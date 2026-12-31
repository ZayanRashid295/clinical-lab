"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { Loader2, Lock, MessageSquare, Pin, Plus, RefreshCw, Search, ThumbsUp } from "lucide-react";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { EmptyState, MUTED, PageHeader, PageShell, SURFACE } from "@/shared/ui/page";
import { useToast } from "@/shared/ui/use-toast";
import { UserIdentity } from "@/shared/components/Common/UserIdentity";
import { cn } from "@/shared/utils/cn";
import {
  discussionsService,
  type Discussion,
  type DiscussionContext,
} from "@/app/services/launch";
import { getApiErrorMessage, toastApiError } from "@/app/services/base/api-http-error";
import { DiscussionDetail } from "./DiscussionDetail";
import { DiscussionFormDialog, EMPTY_DRAFT } from "./DiscussionDialogs";
import { CATEGORIES, categoryLabel, plainPreview, replyCountLabel, timeAgo } from "./discussion-text";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";

const PAGE_SIZE = 30;
/** The server sends no more than this at once. */
const MAX_TAKE = 100;
const SEARCH_DELAY_MS = 300;

export default function DiscussionsPage() {
  const router = useRouter();
  const [page, id] = router.asPath.split(/[?#]/)[0].split("/").filter(Boolean);
  if (page === "discussions" && id) return <DiscussionDetail key={id} id={id} />;
  return <DiscussionList />;
}

function DiscussionList() {
  const router = useRouter();
  const { toast } = useToast();
  const [items, setItems] = useState<Discussion[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [context, setContext] = useState<DiscussionContext | "ALL">("ALL");
  const [writing, setWriting] = useState(false);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  /** Only the newest request may fill the list. */
  const latest = useRef(0);
  const shown = useRef(items);
  shown.current = items;

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchText.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [searchText]);

  const fetchPage = useCallback(
    async (skip: number, size = PAGE_SIZE) => {
      // One more than shown tells whether there is a next page.
      const rows = await discussionsService.list({
        search: search || undefined,
        context: context === "ALL" ? undefined : context,
        skip,
        take: size + 1,
      });
      return { rows: rows.slice(0, size), more: rows.length > size };
    },
    [search, context]
  );

  /** `quiet` keeps the list on the page while it is refreshed. */
  const load = useCallback(async (quiet = false) => {
    const request = quiet ? latest.current : ++latest.current;
    if (!quiet) setLoading(true);
    try {
      const size = quiet ? Math.min(Math.max(shown.current?.length ?? 0, PAGE_SIZE), MAX_TAKE - 1) : PAGE_SIZE;
      const { rows, more } = await fetchPage(0, size);
      if (request !== latest.current) return;
      setItems(rows);
      setHasMore(more);
      setError(null);
    } catch (e: unknown) {
      if (quiet || request !== latest.current) return;
      setError(getApiErrorMessage(e, "Couldn’t load the discussions."));
    } finally {
      if (!quiet && request === latest.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, [fetchPage]);

  useEffect(() => {
    void load();
    return () => {
      latest.current++;
    };
  }, [load]);

  useAutoRefresh(() => load(true), { enabled: !loadingMore });

  const loadMore = async () => {
    // A refresh that is still under way knows fewer rows.
    const request = ++latest.current;
    setLoadingMore(true);
    try {
      const { rows, more } = await fetchPage(items?.length ?? 0);
      if (request !== latest.current) return;
      setItems((prev) => {
        const known = new Set(prev?.map((d) => d.id));
        return [...(prev ?? []), ...rows.filter((d) => !known.has(d.id))];
      });
      setHasMore(more);
    } catch (e: unknown) {
      if (request === latest.current) toastApiError(toast, e, "Couldn’t load more discussions");
    } finally {
      if (request === latest.current) setLoadingMore(false);
    }
  };

  const filtered = search !== "" || context !== "ALL";

  return (
    <PageShell>
      <PageHeader
        title="Discussions"
        icon={MessageSquare}
        description="Ask questions, share insights and learn from the community."
        actions={
          <Button onClick={() => setWriting(true)} className="gap-2">
            <Plus className="h-4 w-4" /> New discussion
          </Button>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className={cn("absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2", MUTED)} aria-hidden />
          <Input
            type="search"
            aria-label="Search discussions"
            placeholder="Search discussions…"
            value={searchText}
            maxLength={100}
            onChange={(e) => setSearchText(e.target.value)}
            className="bg-[color:var(--app-surface)] pl-9 pr-9"
          />
          {loading && items && (
            <Loader2 className={cn("absolute right-3 top-1/2 -mt-2 h-4 w-4 animate-spin", MUTED)} aria-hidden />
          )}
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Category">
          {[{ value: "ALL" as const, label: "All" }, ...CATEGORIES].map((c) => (
            <Button
              key={c.value}
              size="sm"
              variant={context === c.value ? "default" : "outline"}
              aria-pressed={context === c.value}
              onClick={() => setContext(c.value)}
            >
              {c.label}
            </Button>
          ))}
        </div>
      </div>

      {error ? (
        <EmptyState
          icon={RefreshCw}
          title="Discussions couldn’t be loaded"
          description={error}
          action={
            <Button onClick={() => void load()} disabled={loading}>
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Try again
            </Button>
          }
        />
      ) : !items ? (
        <div className={cn("flex items-center justify-center p-12 text-sm", MUTED)} role="status">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading…
        </div>
      ) : items.length === 0 ? (
        filtered ? (
          <EmptyState
            icon={Search}
            title="No matching discussions"
            description="Try another word or category."
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setSearchText("");
                  setSearch("");
                  setContext("ALL");
                }}
              >
                Show all discussions
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={MessageSquare}
            title="No discussions yet"
            description="Be the first to start one."
          />
        )
      ) : (
        <>
          <ul className="space-y-2">
            {items.map((d) => (
              <DiscussionRow key={d.id} discussion={d} />
            ))}
          </ul>
          {hasMore && (
            <div className="mt-4 flex justify-center">
              <Button variant="outline" onClick={loadMore} disabled={loadingMore || loading}>
                {loadingMore && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Show more
              </Button>
            </div>
          )}
        </>
      )}

      {writing && (
        <DiscussionFormDialog
          heading="Start a discussion"
          description="Everyone who is signed in can read it and reply."
          submitLabel="Post"
          value={draft}
          onChange={setDraft}
          onClose={() => setWriting(false)}
          onSubmit={async (value) => {
            const created = await discussionsService.create(value);
            setWriting(false);
            setDraft(EMPTY_DRAFT);
            void router.push(`/discussions/${created.id}`);
          }}
        />
      )}
    </PageShell>
  );
}

function DiscussionRow({ discussion: d }: { discussion: Discussion }) {
  return (
    <li
      className={cn(
        SURFACE,
        "relative flex items-start gap-4 p-4 transition-colors focus-within:ring-2 focus-within:ring-primary-500 hover:bg-[color:var(--app-elevated)]"
      )}
    >
      <div className={cn("flex w-8 shrink-0 flex-col items-center gap-0.5 pt-0.5", MUTED)}>
        <ThumbsUp className="h-4 w-4" aria-hidden />
        <span className="sr-only">Votes:</span>
        <span className="text-sm font-semibold tabular-nums">{d.upvotes}</span>
      </div>
      <div className="min-w-0 flex-1">
        <h2 className="break-words font-semibold">
          {d.pinned && <Pin className="mr-1.5 inline h-3.5 w-3.5 text-amber-500" aria-label="Pinned" />}
          {d.isClosed && <Lock className={cn("mr-1.5 inline h-3.5 w-3.5", MUTED)} aria-label="Closed" />}
          {/* The link covers the whole row. */}
          <Link href={`/discussions/${d.id}`} className="outline-none after:absolute after:inset-0">
            {d.title}
          </Link>
        </h2>
        <p className={cn("mt-1 line-clamp-2 break-words text-sm", MUTED)}>{plainPreview(d.body)}</p>
        <div className={cn("mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs", MUTED)}>
          <Badge variant="outline">{categoryLabel(d.context)}</Badge>
          <UserIdentity
            user={d.author}
            fallbackId={d.authorId}
            avatarClassName="size-5"
            nameClassName="text-xs font-medium"
          />
          <span>{replyCountLabel(d.replyCount)}</span>
          <span>Last activity {timeAgo(d.lastActivityAt)}</span>
        </div>
      </div>
    </li>
  );
}
