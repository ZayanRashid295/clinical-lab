import React, { useCallback, useEffect, useMemo, useState, useRef } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Loader2, RefreshCw, Search, Upload } from "lucide-react";
import {
  QuestionBuilderService,
  type QuestionUploadList,
  type QuestionUploadRecord,
  type UploadStatus,
} from "@/app/services/questions/question-builder.service";
import { getApiErrorMessage } from "@/app/services/base/api-http-error";
import { isAdminUser } from "@/app/utils/is-admin-user";
import { PageHeader, PageShell } from "@/shared/ui/page";
import { Button } from "@/shared/ui/button";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";

const PAGE_SIZE = 25;
const SURFACE =
  "rounded-xl border border-[color:var(--app-border)] bg-[color:var(--app-surface)]";
const TH =
  "border-b border-[color:var(--app-border)] bg-[color:var(--app-elevated)] px-4 py-2.5 text-left text-xs font-medium text-[color:var(--app-muted)] dark:bg-white/5";
const TD = "px-4 py-3 align-top";

const RED = "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300";
const STATUS: Record<UploadStatus, { label: string; className: string }> = {
  SAVED: {
    label: "Saved",
    className: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
  },
  PENDING: {
    label: "Not saved yet",
    className: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  },
  SAVE_FAILED: { label: "Save failed", className: RED },
  FAILED: { label: "File not accepted", className: RED },
  REPLACED: {
    label: "Uploaded again",
    className: "bg-zinc-100 text-zinc-700 dark:bg-white/10 dark:text-zinc-300",
  },
};
const FILTERS: UploadStatus[] = ["SAVED", "PENDING", "SAVE_FAILED", "FAILED", "REPLACED"];

export default function UploadHistoryContent() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  useEffect(() => setAllowed(isAdminUser()), []);
  if (allowed === null) return null;
  if (!allowed) {
    return (
      <PageShell>
        <PageHeader title="Upload History" description="This page is only available to admins." />
      </PageShell>
    );
  }
  return <UploadHistory />;
}

function UploadHistory() {
  const service = useMemo(() => new QuestionBuilderService(), []);
  const [result, setResult] = useState<QuestionUploadList | null>(null);
  const [status, setStatus] = useState<UploadStatus | undefined>();
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchText.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchText]);

  /** Only the answer for the latest filters may be shown. */
  const latest = useRef(0);

  /** `quiet` keeps the list on the page while loading, and when it fails. */
  const load = useCallback(
    async (quiet = false) => {
      const request = quiet ? latest.current : ++latest.current;
      if (!quiet) {
        setLoading(true);
        setError(null);
      }
      try {
        const res = await service.listUploads({ page, limit: PAGE_SIZE, status, search });
        if (request !== latest.current) return;
        setResult(res);
        setError(null);
      } catch (e) {
        if (!quiet && request === latest.current) setError(getApiErrorMessage(e, "Could not load the upload history."));
      } finally {
        if (!quiet && request === latest.current) setLoading(false);
      }
    },
    [service, page, status, search]
  );

  useEffect(() => {
    void load();
  }, [load]);

  useAutoRefresh(() => load(true));

  const pickStatus = useCallback((next?: UploadStatus) => {
    setStatus(next);
    setPage(1);
  }, []);

  const rows = result?.data ?? [];
  const counts = result?.counts;
  const all = counts ? Object.values(counts).reduce((sum, n) => sum + n, 0) : undefined;
  const pages = result?.pagination.totalPages ?? 0;

  return (
    <PageShell>
      <PageHeader
        title="Upload History"
        description="Every question file uploaded, whether it was saved, and why not if it wasn't."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
              <RefreshCw className={`mr-1.5 h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button size="sm" asChild>
              <Link href="/question-generator">
                <Upload className="mr-1.5 h-4 w-4" />
                Upload questions
              </Link>
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by status">
          <FilterButton label="All" count={all} active={!status} onClick={() => pickStatus()} />
          {FILTERS.map((key) => (
            <FilterButton
              key={key}
              label={STATUS[key].label}
              count={counts?.[key]}
              active={status === key}
              onClick={() => pickStatus(key)}
            />
          ))}
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[color:var(--app-muted)]" />
          <input
            aria-label="Search uploads"
            className="h-9 w-full rounded-lg border border-[color:var(--app-border)] bg-[color:var(--app-surface)] pl-8 pr-3 text-sm outline-none focus:ring-2 focus:ring-[rgba(var(--color-primary-500-rgb),0.35)]"
            placeholder="File, Question Id, title or topic"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
          />
        </div>
      </div>

      <div className={`${SURFACE} mt-4 overflow-hidden`}>
        {error ? (
          <div className="p-10 text-center text-sm text-red-600 dark:text-red-400">
            {error}{" "}
            <button type="button" className="underline" onClick={() => void load()}>
              Try again
            </button>
          </div>
        ) : !result ? (
          <div className="flex items-center justify-center p-12 text-sm text-[color:var(--app-muted)]">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading uploads…
          </div>
        ) : rows.length === 0 ? (
          <div className="p-12 text-center text-sm text-[color:var(--app-muted)]">
            {status || search
              ? "No uploads match these filters."
              : "No uploads recorded yet. Files uploaded from now on will appear here."}
          </div>
        ) : (
          <div className={`overflow-x-auto ${loading ? "opacity-60" : ""}`}>
            <table className="w-full min-w-[860px] border-collapse text-sm">
              <thead>
                <tr>
                  <th className={TH}>File</th>
                  <th className={TH}>Question</th>
                  <th className={TH}>Result</th>
                  <th className={TH}>Uploaded</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <UploadRow key={row.id} row={row} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {pages > 1 ? (
        <div className="mt-4 flex items-center justify-end gap-3 text-sm text-[color:var(--app-muted)]">
          <span>
            Page {page} of {pages}
          </span>
          <Button
            variant="outline"
            size="sm"
            aria-label="Previous page"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => p - 1)}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            aria-label="Next page"
            disabled={page >= pages || loading}
            onClick={() => setPage((p) => p + 1)}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      ) : null}
    </PageShell>
  );
}

function UploadRow({ row }: { row: QuestionUploadRecord }) {
  const status = STATUS[row.status];
  const now =
    row.questionState === "INACTIVE"
      ? "Now inactive in the question bank"
      : row.questionState === "DELETED"
        ? "Deleted from the question bank since"
        : null;
  const place = [row.systemName, row.topicName].filter(Boolean).join(" · ");

  return (
    <tr className="border-t border-[color:var(--app-border)]">
      <td className={`${TD} max-w-[260px] break-words font-medium`}>{row.sourceName}</td>
      <td className={`${TD} max-w-[320px]`}>
        <p>{row.title || (row.status === "FAILED" ? "Could not be read" : "No title in the file")}</p>
        <p className="mt-0.5 text-xs text-[color:var(--app-muted)]">
          {[row.questionCode ? `Id ${row.questionCode}` : null, place].filter(Boolean).join(" · ")}
        </p>
      </td>
      <td className={`${TD} max-w-[380px]`}>
        <span className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${status.className}`}>
          {status.label}
        </span>
        {now ? <p className="mt-1.5 text-xs text-amber-700 dark:text-amber-400">{now}</p> : null}
        {row.error ? (
          <p className="mt-1.5 whitespace-pre-line break-words text-xs text-red-700 dark:text-red-300">
            {row.error}
          </p>
        ) : null}
        {row.warnings?.map((warning) => (
          <p key={warning} className="mt-1.5 text-xs text-amber-700 dark:text-amber-400">
            {warning}
          </p>
        ))}
      </td>
      <td className={`${TD} whitespace-nowrap`}>
        <p>{formatWhen(row.createdAt)}</p>
        {row.uploadedBy ? (
          <p className="mt-0.5 text-xs text-[color:var(--app-muted)]">{row.uploadedBy}</p>
        ) : null}
      </td>
    </tr>
  );
}

function FilterButton({
  label,
  count,
  active,
  onClick,
}: {
  label: string;
  count?: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={
        "rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors " +
        (active
          ? "border-[color:var(--color-primary-500)] bg-[rgba(var(--color-primary-500-rgb),0.12)] text-[color:var(--app-text)]"
          : "border-[color:var(--app-border)] bg-[color:var(--app-surface)] text-[color:var(--app-muted)] hover:text-[color:var(--app-text)]")
      }
    >
      {label}
      {count !== undefined ? <span className="ml-1.5 tabular-nums">{count}</span> : null}
    </button>
  );
}

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
