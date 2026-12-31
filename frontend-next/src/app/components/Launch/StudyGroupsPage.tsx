"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { Globe, Loader2, Lock, LogIn, Plus, RefreshCw, Search, Users } from "lucide-react";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { EmptyState, MUTED, PageHeader, PageShell, SURFACE } from "@/shared/ui/page";
import { useToast } from "@/shared/ui/use-toast";
import { cn } from "@/shared/utils/cn";
import { studyGroupsService, type StudyGroup } from "@/app/services/launch";
import { getApiErrorMessage, toastApiError } from "@/app/services/base/api-http-error";
import { StudyGroupDetail } from "./StudyGroupDetail";
import {
  EMPTY_GROUP,
  GroupFormDialog,
  GroupIcon,
  JoinByCodeDialog,
  memberCountLabel,
} from "./StudyGroupDialogs";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";

const PAGE_SIZE = 30;
/** The server sends no more than this at once. */
const MAX_TAKE = 100;
const SEARCH_DELAY_MS = 300;

type Tab = "mine" | "discover";

export default function StudyGroupsPage() {
  const router = useRouter();
  const [page, id] = router.asPath.split(/[?#]/)[0].split("/").filter(Boolean);
  if (page === "study-groups" && id) return <StudyGroupDetail key={id} id={id} />;
  return <GroupList />;
}

function GroupList() {
  const router = useRouter();
  const { toast } = useToast();
  const [tab, setTab] = useState<Tab>("mine");
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<StudyGroup[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"new" | "code" | null>(null);
  const [draft, setDraft] = useState(EMPTY_GROUP);
  /** Only the newest request may fill the list. */
  const latest = useRef(0);
  const shown = useRef(items);
  shown.current = items;

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchText.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [searchText]);

  // The search belongs to "Discover" only.
  const query = tab === "discover" ? search : "";

  const fetchPage = useCallback(
    async (skip: number, size = PAGE_SIZE) => {
      if (tab === "mine") return { rows: await studyGroupsService.listMine(), more: false };
      // One more than shown tells whether there is a next page.
      const rows = await studyGroupsService.discover({
        search: query || undefined,
        skip,
        take: size + 1,
      });
      return { rows: rows.slice(0, size), more: rows.length > size };
    },
    [tab, query]
  );

  /** `quiet` keeps the list on the page while it is refreshed. */
  const load = useCallback(async (quiet = false) => {
    const request = quiet ? latest.current : ++latest.current;
    if (!quiet) {
      setItems(null);
      setError(null);
      setLoadingMore(false);
    }
    try {
      const size = quiet ? Math.min(Math.max(shown.current?.length ?? 0, PAGE_SIZE), MAX_TAKE - 1) : PAGE_SIZE;
      const { rows, more } = await fetchPage(0, size);
      if (request !== latest.current) return;
      setItems(rows);
      setHasMore(more);
      setError(null);
    } catch (e: unknown) {
      if (!quiet && request === latest.current) {
        setError(getApiErrorMessage(e, "Couldn’t load the study groups."));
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
        const known = new Set(prev?.map((g) => g.id));
        return [...(prev ?? []), ...rows.filter((g) => !known.has(g.id))];
      });
      setHasMore(more);
    } catch (e: unknown) {
      if (request === latest.current) toastApiError(toast, e, "Couldn’t load more groups");
    } finally {
      if (request === latest.current) setLoadingMore(false);
    }
  };

  const join = async (group: StudyGroup) => {
    setJoiningId(group.id);
    try {
      await studyGroupsService.join(group.id);
      void router.push(`/study-groups/${group.id}`);
    } catch (e: unknown) {
      toastApiError(toast, e, "Couldn’t join the group");
      setJoiningId(null);
    }
  };

  return (
    <PageShell>
      <PageHeader
        title="Study Groups"
        icon={Users}
        description="Connect with peers, share notes and study together."
        actions={
          <>
            <Button variant="outline" onClick={() => setDialog("code")} className="gap-2">
              <LogIn className="h-4 w-4" /> Join with a code
            </Button>
            <Button onClick={() => setDialog("new")} className="gap-2">
              <Plus className="h-4 w-4" /> Create group
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex gap-2" role="group" aria-label="Which groups">
          {(["mine", "discover"] as const).map((t) => (
            <Button
              key={t}
              size="sm"
              variant={tab === t ? "default" : "outline"}
              aria-pressed={tab === t}
              onClick={() => setTab(t)}
            >
              {t === "mine" ? "My groups" : "Discover"}
            </Button>
          ))}
        </div>
        {tab === "discover" && (
          <div className="relative flex-1 sm:max-w-md">
            <Search className={cn("absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2", MUTED)} aria-hidden />
            <Input
              type="search"
              aria-label="Search open groups"
              placeholder="Search open groups…"
              value={searchText}
              maxLength={100}
              onChange={(e) => setSearchText(e.target.value)}
              className="bg-[color:var(--app-surface)] pl-9"
            />
          </div>
        )}
      </div>

      {error ? (
        <EmptyState
          icon={RefreshCw}
          title="Study groups couldn’t be loaded"
          description={error}
          action={<Button onClick={() => void load()}>Try again</Button>}
        />
      ) : !items ? (
        <div className={cn("flex items-center justify-center p-12 text-sm", MUTED)} role="status">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading…
        </div>
      ) : items.length === 0 ? (
        tab === "mine" ? (
          <EmptyState
            icon={Users}
            title="You’re not in a group yet"
            description="Find an open group, join one with a code or create your own."
            action={<Button onClick={() => setTab("discover")}>Discover groups</Button>}
          />
        ) : query ? (
          <EmptyState icon={Search} title="No matching groups" description="Try another word." />
        ) : (
          <EmptyState icon={Users} title="No open groups yet" description="Create the first one." />
        )
      ) : (
        <>
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {items.map((g) => (
              <GroupCard
                key={g.id}
                group={g}
                showJoined={tab === "discover"}
                busy={joiningId !== null}
                onJoin={() => void join(g)}
              />
            ))}
          </ul>
          {hasMore && (
            <div className="mt-4 flex justify-center">
              <Button variant="outline" onClick={loadMore} disabled={loadingMore}>
                {loadingMore && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Show more
              </Button>
            </div>
          )}
        </>
      )}

      {dialog === "new" && (
        <GroupFormDialog
          heading="Create a group"
          description="You become its owner and can change everything later."
          submitLabel="Create"
          value={draft}
          onChange={setDraft}
          onClose={() => setDialog(null)}
          onSubmit={async (value) => {
            const group = await studyGroupsService.create(value);
            setDialog(null);
            setDraft(EMPTY_GROUP);
            void router.push(`/study-groups/${group.id}`);
          }}
        />
      )}
      {dialog === "code" && (
        <JoinByCodeDialog
          onClose={() => setDialog(null)}
          onSubmit={async (code) => {
            const { groupId } = await studyGroupsService.joinByCode(code);
            setDialog(null);
            void router.push(`/study-groups/${groupId}`);
          }}
        />
      )}
    </PageShell>
  );
}

function GroupCard({
  group: g,
  showJoined,
  busy,
  onJoin,
}: {
  group: StudyGroup;
  showJoined: boolean;
  busy: boolean;
  onJoin: () => void;
}) {
  const Access = g.isPrivate ? Lock : Globe;
  return (
    <li
      className={cn(
        SURFACE,
        "relative flex flex-col gap-3 p-4 transition-colors focus-within:ring-2 focus-within:ring-primary-500 hover:bg-[color:var(--app-elevated)]"
      )}
    >
      <div className="flex items-start gap-3">
        <GroupIcon group={g} />
        <div className="min-w-0 flex-1">
          <h2 className="break-words font-semibold leading-snug">
            {/* The link covers the whole card. */}
            <Link href={`/study-groups/${g.id}`} className="outline-none after:absolute after:inset-0">
              {g.name}
            </Link>
          </h2>
          {g.description && (
            <p className={cn("mt-1 line-clamp-2 break-words text-sm", MUTED)}>{g.description}</p>
          )}
        </div>
      </div>
      <div className={cn("mt-auto flex min-h-9 flex-wrap items-center gap-x-3 gap-y-1 text-xs", MUTED)}>
        <Badge variant="outline">{g.category}</Badge>
        <span className="inline-flex items-center gap-1">
          <Access className="h-3.5 w-3.5" aria-hidden /> {g.isPrivate ? "Private" : "Open"}
        </span>
        <span>{memberCountLabel(g.memberCount)}</span>
        {!g.isMember ? (
          <Button size="sm" className="relative z-10 ml-auto" disabled={busy} onClick={onJoin}>
            Join
          </Button>
        ) : (
          showJoined && <span className="ml-auto font-medium">Joined</span>
        )}
      </div>
    </li>
  );
}
