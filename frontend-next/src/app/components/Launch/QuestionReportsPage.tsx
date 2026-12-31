"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ExternalLink, Flag, Inbox, Loader2, MessageSquare, RefreshCw, Search, ShieldCheck } from "lucide-react";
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
  onNotification,
  questionReportsService,
  type QuestionReport,
  type QuestionReportStatus,
} from "@/app/services/launch";
import { getApiErrorMessage, toastApiError } from "@/app/services/base/api-http-error";
import { timeAgo } from "./discussion-text";
import { isSupport } from "./feedback-options";
import { Choice, FormDialog } from "./FormDialog";
import {
  MAX_REPORT_TEXT,
  REASON_LABELS,
  REPORT_STATUS_COLORS,
  REPORT_STATUS_LABELS,
  REPORT_STATUSES,
} from "./report-options";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";

const PAGE_SIZE = 30;
/** The most the server sends at once. */
const MAX_TAKE = 100;
const SEARCH_DELAY_MS = 300;
/** Longer texts are folded. */
const LONG_TEXT = 280;

export default function QuestionReportsPage() {
  const { toast } = useToast();
  const [support] = useState(isSupport);
  const [status, setStatus] = useState<QuestionReportStatus | null>(null);
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<QuestionReport[] | null>(null);
  const [counts, setCounts] = useState<Partial<Record<QuestionReportStatus, number>> | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answering, setAnswering] = useState<QuestionReport | null>(null);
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
      const rows = await questionReportsService.list({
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
      questionReportsService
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
          setError(getApiErrorMessage(e, "Couldn’t load the reports."));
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
        if (n.type?.startsWith("QUESTION_REPORT")) void load(true);
      }),
    [load]
  );

  useAutoRefresh(() => load(true), { enabled: !loadingMore });

  const loadMore = async () => {
    // A refresh that is still under way knows fewer rows.
    const request = ++latest.current;
    setLoadingMore(true);
    try {
      const { rows, more } = await fetchPage(items?.length ?? 0);
      if (request !== latest.current) return;
      setItems((prev) => {
        const known = new Set(prev?.map((r) => r.id));
        return [...(prev ?? []), ...rows.filter((r) => !known.has(r.id))];
      });
      setHasMore(more);
    } catch (e: unknown) {
      if (request === latest.current) toastApiError(toast, e, "Couldn’t load more reports");
    } finally {
      if (request === latest.current) setLoadingMore(false);
    }
  };

  const total = counts && Object.values(counts).reduce((sum, n) => sum + n, 0);
  const filtered = status !== null || search !== "";

  return (
    <PageShell>
      <PageHeader
        title={support ? "Question Reports" : "My Reports"}
        icon={support ? ShieldCheck : Flag}
        description={
          support
            ? "Mistakes in questions that students have reported. Finished reports are at the end."
            : "Found a mistake in a question? Answer it in a test, then press “Report a problem”. Our answers appear here."
        }
      />

      <div className="mb-4 flex flex-col gap-3">
        <div className="relative w-full sm:max-w-md">
          <Search className={cn("absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2", MUTED)} aria-hidden />
          <Input
            type="search"
            aria-label="Search reports"
            placeholder={support ? "Search by text, name or e-mail…" : "Search your reports…"}
            value={searchText}
            maxLength={100}
            onChange={(e) => setSearchText(e.target.value)}
            className="bg-[color:var(--app-surface)] pl-9"
          />
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Status">
          {[null, ...REPORT_STATUSES].map((s) => (
            <Button
              key={s ?? "ALL"}
              size="sm"
              variant={status === s ? "default" : "outline"}
              aria-pressed={status === s}
              onClick={() => setStatus(s)}
              className="gap-1.5"
            >
              {s ? REPORT_STATUS_LABELS[s] : "All"}
              {counts && <span className="text-xs opacity-75">{s ? counts[s] ?? 0 : total}</span>}
            </Button>
          ))}
        </div>
      </div>

      {error ? (
        <EmptyState
          icon={RefreshCw}
          title="The reports couldn’t be loaded"
          description={error}
          action={<Button onClick={() => void load()}>Try again</Button>}
        />
      ) : !items ? (
        <div className={cn("flex items-center justify-center p-12 text-sm", MUTED)} role="status">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading…
        </div>
      ) : items.length === 0 ? (
        filtered ? (
          <EmptyState icon={Search} title="No matching reports" description="Try another status or word." />
        ) : (
          <EmptyState
            icon={Inbox}
            title="No reports yet"
            description={
              support ? "New reports from students appear here." : "Questions you report in a test appear here."
            }
          />
        )
      ) : (
        <>
          <ul className="space-y-2">
            {items.map((r) => (
              <ReportCard key={r.id} report={r} onAnswer={support ? () => setAnswering(r) : undefined} />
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

      {answering && (
        <AnswerDialog
          report={answering}
          onClose={() => setAnswering(null)}
          onSaved={() => {
            setAnswering(null);
            void load(true);
          }}
        />
      )}
    </PageShell>
  );
}

/** `onAnswer` is only given to support. */
function ReportCard({ report: r, onAnswer }: { report: QuestionReport; onAnswer?: () => void }) {
  return (
    <li className={cn(SURFACE, "p-4")}>
      <div className="flex items-start justify-between gap-3">
        <h2 className="min-w-0 break-words font-semibold leading-snug">
          {REASON_LABELS[r.reason]}
          {r.question?.number && <span className={cn("ml-2 text-sm font-normal", MUTED)}>Question {r.question.number}</span>}
        </h2>
        <Badge className={cn("shrink-0", REPORT_STATUS_COLORS[r.status])}>{REPORT_STATUS_LABELS[r.status]}</Badge>
      </div>
      <p className={cn("mt-1 break-words text-sm", MUTED)}>
        {r.question ? r.question.text : "This question has been removed."}
      </p>
      {r.details && <LongText text={r.details} className="mt-3" />}
      {r.resolution && (
        <div className="mt-3 border-l-2 border-primary-500 pl-3">
          <p className="text-xs font-semibold">{onAnswer ? "Answer to the student" : "Our answer"}</p>
          <LongText text={r.resolution} />
        </div>
      )}
      <p className={cn("mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs", MUTED)}>
        {onAnswer && (
          <span className="font-medium text-[color:var(--app-text)]">{displayName(r.reporter, r.reporterId)}</span>
        )}
        <span>Reported {timeAgo(r.createdAt)}</span>
        {r.resolvedAt && (
          <span>
            {REPORT_STATUS_LABELS[r.status]} {timeAgo(r.resolvedAt)}
          </span>
        )}
      </p>
      {onAnswer && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" onClick={onAnswer} className="gap-2">
            <MessageSquare className="h-4 w-4" /> Answer
          </Button>
          {r.question && (
            <Button size="sm" variant="outline" className="gap-2" asChild>
              <Link href={`/question-generator/admin?questionId=${encodeURIComponent(r.questionId)}`}>
                <ExternalLink className="h-4 w-4" /> Open question
              </Link>
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

function LongText({ text, className }: { text: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > LONG_TEXT || text.split("\n").length > 4;
  return (
    <div className={cn("text-sm", className)}>
      <p className={cn("whitespace-pre-wrap break-words", long && !open && "line-clamp-4")}>{text}</p>
      {long && (
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="mt-1 font-medium text-primary-700 hover:underline dark:text-primary-300"
        >
          {open ? "Show less" : "Show all"}
        </button>
      )}
    </div>
  );
}

function AnswerDialog({
  report,
  onSaved,
  onClose,
}: {
  report: QuestionReport;
  onSaved: () => void;
  onClose: () => void;
}) {
  const [status, setStatus] = useState(report.status);
  const [note, setNote] = useState(report.resolution ?? "");
  const unchanged = status === report.status && note.trim() === (report.resolution ?? "");
  return (
    <FormDialog
      heading="Answer this report"
      description="The student gets a notification and sees the status and your note. The question itself isn’t changed."
      submitLabel="Save"
      problem={unchanged ? "Change the status or the note first." : null}
      onSubmit={async () => {
        await questionReportsService.update(report.id, { status, resolution: note.trim() });
        onSaved();
      }}
      onClose={onClose}
    >
      <Choice legend="Status" labels={REPORT_STATUS_LABELS} value={status} onChange={setStatus} />
      <div className="space-y-1.5">
        <Label htmlFor="report-note">Note to the student (optional)</Label>
        <Textarea
          id="report-note"
          rows={4}
          value={note}
          maxLength={MAX_REPORT_TEXT}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>
    </FormDialog>
  );
}
