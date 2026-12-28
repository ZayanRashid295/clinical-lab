"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { Inbox, LifeBuoy, Loader2, Plus, RefreshCw, Search, ShieldCheck } from "lucide-react";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { EmptyState, MUTED, PageHeader, PageShell, SURFACE } from "@/shared/ui/page";
import { Textarea } from "@/shared/ui/textarea";
import { useToast } from "@/shared/ui/use-toast";
import { displayName } from "@/shared/components/Common/UserIdentity";
import { cn } from "@/shared/utils/cn";
import {
  feedbackService,
  onNotification,
  type CreateFeedbackPayload,
  type FeedbackCategory,
  type FeedbackPriority,
  type FeedbackStatus,
  type FeedbackTicket,
} from "@/app/services/launch";
import { getApiErrorMessage, toastApiError } from "@/app/services/base/api-http-error";
import { plainPreview, timeAgo } from "./discussion-text";
import {
  CATEGORY_LABELS,
  isSupport,
  MAX_SUBJECT,
  MAX_TICKET_TEXT,
  PRIORITY_LABELS,
  STATUS_COLORS,
  statusLabel,
  STATUSES,
} from "./feedback-options";
import { FeedbackTicketView } from "./FeedbackTicketView";
import { FormDialog } from "./FormDialog";

const PAGE_SIZE = 30;
/** The most the server sends at once. */
const MAX_TAKE = 100;
const SEARCH_DELAY_MS = 300;

const EMPTY_TICKET: Required<CreateFeedbackPayload> = {
  subject: "",
  body: "",
  category: "GENERAL",
  priority: "NORMAL",
};

export default function FeedbackPage() {
  const router = useRouter();
  const [page, id] = router.asPath.split(/[?#]/)[0].split("/").filter(Boolean);
  if (page === "feedback" && id) return <FeedbackTicketView key={id} id={id} />;
  return <TicketList />;
}

function TicketList() {
  const router = useRouter();
  const { toast } = useToast();
  const [support] = useState(isSupport);
  const [status, setStatus] = useState<FeedbackStatus | null>(null);
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<FeedbackTicket[] | null>(null);
  const [counts, setCounts] = useState<Partial<Record<FeedbackStatus, number>> | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  const [draft, setDraft] = useState(EMPTY_TICKET);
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
      const rows = await feedbackService.list({
        status: status ?? undefined,
        search: search || undefined,
        skip,
        take: size + 1,
      });
      return { rows: rows.slice(0, size), more: rows.length > size };
    },
    [status, search]
  );

  /** `quiet` keeps the current list on the page while it is refreshed. */
  const load = useCallback(
    async (quiet = false) => {
      const request = ++latest.current;
      setLoadingMore(false);
      if (!quiet) {
        setItems(null);
        setError(null);
      }
      // The numbers are an extra; the list works without them.
      feedbackService
        .counts()
        .then((c) => request === latest.current && setCounts(c))
        .catch(() => undefined);
      try {
        const size = quiet ? Math.min(Math.max(shown.current?.length ?? 0, PAGE_SIZE), MAX_TAKE - 1) : PAGE_SIZE;
        const { rows, more } = await fetchPage(0, size);
        if (request !== latest.current) return;
        setItems(rows);
        setHasMore(more);
        setError(null);
      } catch (e: unknown) {
        if (request === latest.current && !(quiet && shown.current)) {
          setError(getApiErrorMessage(e, "Couldn’t load the tickets."));
        }
      }
    },
    [fetchPage]
  );

  useEffect(() => {
    void load();
    return () => {
      latest.current++;
    };
  }, [load]);

  useEffect(
    () =>
      onNotification((n) => {
        if ((n.data as { ticketId?: string } | null)?.ticketId) void load(true);
      }),
    [load]
  );

  const loadMore = async () => {
    const request = latest.current;
    setLoadingMore(true);
    try {
      const { rows, more } = await fetchPage(items?.length ?? 0);
      if (request !== latest.current) return;
      setItems((prev) => {
        const known = new Set(prev?.map((t) => t.id));
        return [...(prev ?? []), ...rows.filter((t) => !known.has(t.id))];
      });
      setHasMore(more);
    } catch (e: unknown) {
      if (request === latest.current) toastApiError(toast, e, "Couldn’t load more tickets");
    } finally {
      if (request === latest.current) setLoadingMore(false);
    }
  };

  const total = counts && Object.values(counts).reduce((sum, n) => sum + n, 0);
  const filtered = status !== null || search !== "";
  const newTicket = (
    <Button onClick={() => setWriting(true)} className="gap-2">
      <Plus className="h-4 w-4" /> New ticket
    </Button>
  );

  return (
    <PageShell>
      <PageHeader
        title={support ? "Support Inbox" : "Feedback & Support"}
        icon={support ? ShieldCheck : LifeBuoy}
        description={
          support
            ? "Answer feedback and support tickets. Finished tickets are at the end."
            : "Report a problem, suggest something or ask for help. Our answers appear here."
        }
        actions={!support && newTicket}
      />

      <div className="mb-4 flex flex-col gap-3">
        <div className="relative w-full sm:max-w-md">
          <Search className={cn("absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2", MUTED)} aria-hidden />
          <Input
            type="search"
            aria-label="Search tickets"
            placeholder={support ? "Search by text, name or e-mail…" : "Search your tickets…"}
            value={searchText}
            maxLength={100}
            onChange={(e) => setSearchText(e.target.value)}
            className="bg-[color:var(--app-surface)] pl-9"
          />
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Status">
          {[null, ...STATUSES].map((s) => (
            <Button
              key={s ?? "ALL"}
              size="sm"
              variant={status === s ? "default" : "outline"}
              aria-pressed={status === s}
              onClick={() => setStatus(s)}
              className="gap-1.5"
            >
              {s ? statusLabel(s, support) : "All"}
              {counts && <span className="text-xs opacity-75">{s ? counts[s] ?? 0 : total}</span>}
            </Button>
          ))}
        </div>
      </div>

      {error ? (
        <EmptyState
          icon={RefreshCw}
          title="The tickets couldn’t be loaded"
          description={error}
          action={<Button onClick={() => void load()}>Try again</Button>}
        />
      ) : !items ? (
        <div className={cn("flex items-center justify-center p-12 text-sm", MUTED)} role="status">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading…
        </div>
      ) : items.length === 0 ? (
        filtered ? (
          <EmptyState icon={Search} title="No matching tickets" description="Try another status or word." />
        ) : support ? (
          <EmptyState icon={Inbox} title="No tickets yet" description="New tickets from students appear here." />
        ) : (
          <EmptyState
            icon={Inbox}
            title="No tickets yet"
            description="Tell us what is on your mind and we’ll answer here."
            action={newTicket}
          />
        )
      ) : (
        <>
          <ul className="space-y-2">
            {items.map((t) => (
              <TicketCard key={t.id} ticket={t} support={support} />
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

      {writing && (
        <NewTicketDialog
          value={draft}
          onChange={setDraft}
          onClose={() => setWriting(false)}
          onSubmit={async () => {
            const ticket = await feedbackService.create(draft);
            setWriting(false);
            setDraft(EMPTY_TICKET);
            void router.push(`/feedback/${ticket.id}`);
          }}
        />
      )}
    </PageShell>
  );
}

function TicketCard({ ticket: t, support }: { ticket: FeedbackTicket; support: boolean }) {
  const pressing = t.priority === "HIGH" || t.priority === "URGENT";
  return (
    <li
      className={cn(
        SURFACE,
        "relative p-4 transition-colors focus-within:ring-2 focus-within:ring-primary-500 hover:bg-[color:var(--app-elevated)]"
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <h2 className="min-w-0 break-words font-semibold leading-snug">
          {/* The link covers the whole card. */}
          <Link href={`/feedback/${t.id}`} className="outline-none after:absolute after:inset-0">
            {t.subject}
          </Link>
        </h2>
        <Badge className={cn("shrink-0", STATUS_COLORS[t.status])}>{statusLabel(t.status, support)}</Badge>
      </div>
      <p className={cn("mt-1 line-clamp-2 break-words text-sm", MUTED)}>{plainPreview(t.body)}</p>
      <p className={cn("mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs", MUTED)}>
        {support && (
          <span className="font-medium text-[color:var(--app-text)]">{displayName(t.user, t.userId)}</span>
        )}
        <span>{CATEGORY_LABELS[t.category]}</span>
        {(support || pressing) && (
          <span className={cn(pressing && "font-semibold text-red-600 dark:text-red-400")}>
            {PRIORITY_LABELS[t.priority]} priority
          </span>
        )}
        <span>Last activity {timeAgo(t.lastReplyAt)}</span>
      </p>
    </li>
  );
}

function NewTicketDialog({
  value,
  onChange,
  onSubmit,
  onClose,
}: {
  value: Required<CreateFeedbackPayload>;
  onChange: (value: Required<CreateFeedbackPayload>) => void;
  onSubmit: () => Promise<void>;
  onClose: () => void;
}) {
  return (
    <FormDialog
      heading="New ticket"
      description="Only you and our support team can read it."
      submitLabel="Send"
      errorFallback="Couldn’t send the ticket. Please try again."
      problem={!value.subject.trim() ? "Enter a subject." : !value.body.trim() ? "Describe your request." : null}
      onSubmit={onSubmit}
      onClose={onClose}
    >
      <div className="space-y-1.5">
        <Label htmlFor="ticket-subject">Subject</Label>
        <Input
          id="ticket-subject"
          value={value.subject}
          maxLength={MAX_SUBJECT}
          onChange={(e) => onChange({ ...value, subject: e.target.value })}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ticket-body">Description</Label>
        <Textarea
          id="ticket-body"
          rows={6}
          value={value.body}
          maxLength={MAX_TICKET_TEXT}
          onChange={(e) => onChange({ ...value, body: e.target.value })}
        />
      </div>
      <Choice
        legend="Category"
        labels={CATEGORY_LABELS}
        value={value.category}
        onChange={(category: FeedbackCategory) => onChange({ ...value, category })}
      />
      <Choice
        legend="Priority"
        labels={PRIORITY_LABELS}
        value={value.priority}
        onChange={(priority: FeedbackPriority) => onChange({ ...value, priority })}
      />
    </FormDialog>
  );
}

function Choice<T extends string>({
  legend,
  labels,
  value,
  onChange,
}: {
  legend: string;
  labels: Record<T, string>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(labels) as T[]).map((option) => (
          <Button
            key={option}
            type="button"
            size="sm"
            variant={value === option ? "default" : "outline"}
            aria-pressed={value === option}
            onClick={() => onChange(option)}
          >
            {labels[option]}
          </Button>
        ))}
      </div>
    </fieldset>
  );
}
