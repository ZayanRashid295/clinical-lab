import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/router";
import { ChevronLeft, ChevronRight, Download, Loader2, RefreshCw, Search } from "lucide-react";
import {
  SampleVisitorsService,
  type SamplePack,
  type SampleVisitor,
  type SampleVisitorDetail,
  type SampleVisitorFilters,
  type SampleVisitorList,
  type VisitorStatus,
} from "@/app/services/admin/sample-visitors.service";
import { getApiErrorMessage } from "@/app/services/base/api-http-error";
import { isAdminUser } from "@/app/utils/is-admin-user";
import { PageHeader, PageShell, Panel, StatTile, SURFACE } from "@/shared/ui/page";
import { Button } from "@/shared/ui/button";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";

const PAGE_SIZE = 25;
/** Visitors in the middle of the sample are followed closely. */
const REFRESH_MS = 15_000;
const PATH = "/admin/sample-visitors";
const MUTED = "text-[color:var(--app-muted)]";
const TH =
  "border-b border-[color:var(--app-border)] bg-[color:var(--app-elevated)] px-4 py-2.5 text-left text-xs font-medium text-[color:var(--app-muted)] dark:bg-white/5";
const TD = "px-4 py-3 align-middle";
const CHIP = "inline-flex whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium";
const GREEN = "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300";
const AMBER = "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300";
const RED = "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300";
const GREY = "bg-zinc-100 text-zinc-700 dark:bg-white/10 dark:text-zinc-300";
const BLUE = "bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300";

const STATUS: Record<VisitorStatus, { label: string; className: string }> = {
  FINISHED: { label: "Finished", className: GREEN },
  IN_PROGRESS: { label: "Doing it now", className: BLUE },
  STOPPED: { label: "Stopped partway", className: AMBER },
  OPENED: { label: "Opened, no answers", className: AMBER },
  FORM_ONLY: { label: "Only filled in the form", className: GREY },
  NOT_RECORDED: { label: "Not recorded", className: GREY },
};
const PACKS: Record<SamplePack, string> = {
  "fcps-medicine-and-allied": "FCPS-1",
  "jcat-medicine-and-allied": "MDMS-1",
};
const PERIODS = [
  { days: 7, label: "Last 7 days" },
  { days: 30, label: "Last 30 days" },
  { days: undefined, label: "All time" },
];

export default function SampleVisitorsContent() {
  const router = useRouter();
  const [allowed, setAllowed] = useState<boolean | null>(null);
  useEffect(() => setAllowed(isAdminUser()), []);
  const visitor = typeof router.query.visitor === "string" ? router.query.visitor : null;

  // The list keeps its filters and page while a visitor is open.
  const [filters, setFilters] = useState<SampleVisitorFilters>({ days: 30 });
  const [page, setPage] = useState(1);

  if (allowed === null || !router.isReady) return null;
  if (!allowed) {
    return (
      <PageShell>
        <PageHeader title="Sample Visitors" description="This page is only available to admins." />
      </PageShell>
    );
  }
  const open = (id: string | null) =>
    void router.push(id ? `${PATH}?visitor=${encodeURIComponent(id)}` : PATH, undefined, { shallow: true });

  return visitor ? (
    <VisitorDetail key={visitor} id={visitor} onOpen={open} />
  ) : (
    <VisitorList filters={filters} setFilters={setFilters} page={page} setPage={setPage} onOpen={open} />
  );
}

function VisitorList({
  filters,
  setFilters,
  page,
  setPage,
  onOpen,
}: {
  filters: SampleVisitorFilters;
  setFilters: React.Dispatch<React.SetStateAction<SampleVisitorFilters>>;
  page: number;
  setPage: React.Dispatch<React.SetStateAction<number>>;
  onOpen: (id: string) => void;
}) {
  const service = useMemo(() => new SampleVisitorsService(), []);
  const [result, setResult] = useState<SampleVisitorList | null>(null);
  const [searchText, setSearchText] = useState(filters.search ?? "");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const change = (next: SampleVisitorFilters) => {
    setFilters((prev) => ({ ...prev, ...next }));
    setPage(1);
  };

  useEffect(() => {
    const search = searchText.trim();
    if (search === (filters.search ?? "")) return;
    const timer = setTimeout(() => {
      setFilters((prev) => ({ ...prev, search }));
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchText, filters.search, setFilters, setPage]);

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
        const res = await service.list({ ...filters, search: filters.search || undefined, page, limit: PAGE_SIZE });
        if (request !== latest.current) return;
        setResult(res);
        setError(null);
      } catch (e) {
        if (!quiet && request === latest.current) setError(getApiErrorMessage(e, "Could not load the visitors."));
      } finally {
        if (!quiet && request === latest.current) setLoading(false);
      }
    },
    [service, filters, page]
  );

  useEffect(() => {
    void load();
  }, [load]);

  useAutoRefresh(() => load(true), { every: REFRESH_MS });

  const download = async () => {
    setExporting(true);
    setExportError(null);
    try {
      await downloadWorkbook(await service.all({ ...filters, search: filters.search || undefined }));
    } catch (e) {
      setExportError(getApiErrorMessage(e, "Could not make the Excel file. Please try again."));
    } finally {
      setExporting(false);
    }
  };

  const rows = result?.data ?? [];
  const totals = result?.totals;
  const pages = result?.pagination.totalPages ?? 0;
  const share = (n: number) => `${Math.round((n / (totals?.visitors || 1)) * 100)}% of visitors`;

  return (
    <PageShell>
      <PageHeader
        title="Sample Visitors"
        description="Everyone who filled in the free sample form, and what they did in the sample."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
              <RefreshCw className={`mr-1.5 h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button size="sm" onClick={() => void download()} disabled={exporting || !rows.length}>
              {exporting ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <Download className="mr-1.5 h-4 w-4" />
              )}
              Download Excel
            </Button>
          </>
        }
      />
      {exportError ? (
        <p role="alert" className="mb-4 text-sm text-red-600 dark:text-red-400">
          {exportError}
        </p>
      ) : null}

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Visitors" value={totals?.visitors ?? "–"} hint="filled in the form" />
        <StatTile label="Started" value={totals?.started ?? "–"} hint={totals ? share(totals.started) : " "} />
        <StatTile label="Finished" value={totals?.finished ?? "–"} hint="saw their results" />
        <StatTile
          label="Average score"
          value={totals?.averageScore == null ? "–" : `${totals.averageScore}%`}
          hint="of answered questions"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by exam">
            <FilterButton label="All" active={!filters.pack} onClick={() => change({ pack: undefined })} />
            {(Object.keys(PACKS) as SamplePack[]).map((pack) => (
              <FilterButton
                key={pack}
                label={PACKS[pack]}
                active={filters.pack === pack}
                onClick={() => change({ pack })}
              />
            ))}
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by date">
            {PERIODS.map(({ days, label }) => (
              <FilterButton key={label} label={label} active={filters.days === days} onClick={() => change({ days })} />
            ))}
          </div>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className={`pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 ${MUTED}`} />
          <input
            aria-label="Search visitors"
            maxLength={200}
            className="h-9 w-full rounded-lg border border-[color:var(--app-border)] bg-[color:var(--app-surface)] pl-8 pr-3 text-sm outline-none focus:ring-2 focus:ring-[rgba(var(--color-primary-500-rgb),0.35)]"
            placeholder="Name, email or number"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
          />
        </div>
      </div>

      <div className={`${SURFACE} mt-4 overflow-hidden`}>
        {error ? (
          <LoadError message={error} onRetry={() => void load()} />
        ) : !result ? (
          <Loading text="Loading visitors…" />
        ) : rows.length === 0 ? (
          <div className={`p-12 text-center text-sm ${MUTED}`}>
            {filters.pack || filters.days || filters.search
              ? "No visitors match these filters."
              : "Nobody has filled in the free sample form yet."}
          </div>
        ) : (
          <div className={`overflow-x-auto ${loading ? "opacity-60" : ""}`}>
            <table className="w-full min-w-[900px] border-collapse text-sm">
              <thead>
                <tr>
                  <th className={TH}>Visitor</th>
                  <th className={TH}>Contact number</th>
                  <th className={TH}>Sample</th>
                  <th className={TH}>What they did</th>
                  <th className={TH}>Score</th>
                  <th className={TH}>Last visit</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <VisitorRow key={row.email} row={row} onOpen={() => onOpen(row.id)} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {pages > 1 ? (
        <div className={`mt-4 flex items-center justify-end gap-3 text-sm ${MUTED}`}>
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

function VisitorRow({ row, onOpen }: { row: SampleVisitor; onOpen: () => void }) {
  return (
    <tr
      className="cursor-pointer border-t border-[color:var(--app-border)] hover:bg-[color:var(--app-elevated)] dark:hover:bg-white/5"
      onClick={onOpen}
    >
      <td className={`${TD} max-w-[320px]`}>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <button
            type="button"
            className="break-words text-left font-medium hover:underline"
            onClick={(e) => {
              e.stopPropagation();
              onOpen();
            }}
          >
            {fullName(row)}
          </button>
          {row.hasAccount ? (
            <span
              className={`${CHIP} bg-[rgba(var(--color-primary-500-rgb),0.12)] text-[color:var(--color-primary-700)] dark:text-[color:var(--color-primary-300)]`}
            >
              Has an account
            </span>
          ) : null}
          {row.visits > 1 ? <span className={`${CHIP} ${GREY}`}>{row.visits} visits</span> : null}
        </div>
        <p className={`mt-0.5 break-all text-xs ${MUTED}`}>{row.email}</p>
      </td>
      <td className={`${TD} whitespace-nowrap tabular-nums`}>
        {row.phone ?? <span className={MUTED}>Not given</span>}
      </td>
      <td className={`${TD} whitespace-nowrap`}>{PACKS[row.pack] ?? row.pack}</td>
      <td className={`${TD} w-[270px]`}>
        <span className={`${CHIP} ${STATUS[row.status].className}`}>{STATUS[row.status].label}</span>
        {row.questionCount > 0 ? (
          <>
            <span className={`ml-2 whitespace-nowrap text-xs ${MUTED}`}>
              {row.answeredCount} of {row.questionCount} answered
            </span>
            <Bar value={row.answeredCount} of={row.questionCount} />
          </>
        ) : null}
      </td>
      <td className={`${TD} font-semibold tabular-nums`}>{row.score == null ? "–" : `${row.score}%`}</td>
      <td className={`${TD} whitespace-nowrap ${MUTED}`}>{formatWhen(row.lastVisitAt)}</td>
    </tr>
  );
}

type QuestionFilter = "answered" | "wrong" | "skipped";

function VisitorDetail({ id, onOpen }: { id: string; onOpen: (id: string | null) => void }) {
  const service = useMemo(() => new SampleVisitorsService(), []);
  const [visitor, setVisitor] = useState<SampleVisitorDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<QuestionFilter>("answered");

  const load = useCallback(
    async (quiet = false) => {
      if (!quiet) setError(null);
      try {
        setVisitor(await service.detail(id));
        setError(null);
      } catch (e) {
        if (!quiet) setError(getApiErrorMessage(e, "Could not load this visitor."));
      }
    },
    [service, id]
  );

  useEffect(() => {
    void load();
  }, [load]);

  useAutoRefresh(() => load(true), { every: REFRESH_MS });

  const back = (
    <button
      type="button"
      className={`mb-3 inline-flex items-center gap-1 text-sm ${MUTED} hover:text-[color:var(--app-text)]`}
      onClick={() => onOpen(null)}
    >
      <ChevronLeft className="h-4 w-4" /> Sample Visitors
    </button>
  );

  if (error || !visitor) {
    return (
      <PageShell>
        {back}
        <div className={SURFACE}>
          {error ? (
            <LoadError message={error} onRetry={() => void load()} />
          ) : (
            <Loading text="Loading visitor…" />
          )}
        </div>
      </PageShell>
    );
  }

  const lists: Record<QuestionFilter, SampleVisitorDetail["questions"]> = {
    answered: visitor.questions.filter((q) => q.selected),
    wrong: visitor.questions.filter((q) => q.selected && !q.isCorrect),
    skipped: visitor.questions.filter((q) => !q.selected),
  };
  const shown = lists[filter];
  const account = visitor.accountCreatedAt;
  const form: Array<[string, React.ReactNode]> = [
    ["Name", fullName(visitor)],
    [
      "Email",
      <a key="email" className="break-all hover:underline" href={`mailto:${visitor.email}`}>
        {visitor.email}
      </a>,
    ],
    [
      "Contact number",
      visitor.phone ? (
        <a key="phone" className="hover:underline" href={`tel:${visitor.phone}`}>
          {visitor.phone}
        </a>
      ) : (
        "Not given"
      ),
    ],
    ["Graduating year", visitor.graduatingYear ?? "Not given"],
    ["Country", visitor.country ?? "Not given"],
    ["Filled in", formatWhen(visitor.createdAt)],
  ];

  return (
    <PageShell>
      {back}
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            <span className="break-words">{fullName(visitor)}</span>
            <span className={`${CHIP} tracking-normal ${STATUS[visitor.status].className}`}>
              {STATUS[visitor.status].label}
            </span>
          </span>
        }
        description={`${PACKS[visitor.pack] ?? visitor.pack} sample · ${formatWhen(visitor.createdAt)}`}
        className="mb-5 lg:mb-5"
      />

      {visitor.visits.length > 1 ? (
        <div className="mb-5 flex flex-wrap items-center gap-2" role="group" aria-label="Visits">
          <span className={`text-sm ${MUTED}`}>{visitor.visits.length} visits:</span>
          {visitor.visits.map((v) => (
            <FilterButton
              key={v.id}
              label={`${formatWhen(v.createdAt)} · ${PACKS[v.pack] ?? v.pack}`}
              active={v.id === visitor.id}
              onClick={() => v.id !== visitor.id && onOpen(v.id)}
            />
          ))}
        </div>
      ) : null}

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label="Answered"
          value={visitor.questionCount ? `${visitor.answeredCount} of ${visitor.questionCount}` : "–"}
          hint="questions"
        />
        <StatTile
          label="Score"
          value={visitor.score == null ? "–" : `${visitor.score}%`}
          hint={
            visitor.answeredCount
              ? `${visitor.correctCount} right, ${visitor.answeredCount - visitor.correctCount} wrong`
              : "no answers"
          }
        />
        <StatTile
          label="Time spent"
          value={visitor.answeredCount ? duration(visitor.seconds) : "–"}
          hint={
            visitor.answeredCount
              ? `${duration(visitor.seconds / visitor.answeredCount)} a question`
              : "on questions"
          }
        />
        <StatTile
          label="Has an account"
          value={account ? "Yes" : "No"}
          hint={account ? `created ${formatWhen(account)}` : "not with this email"}
        />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[330px_minmax(0,1fr)]">
        <div className="grid gap-4">
          <Panel>
            <h2 className="mb-3 text-sm font-semibold">From the form</h2>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2.5 text-sm">
              {form.map(([label, value]) => (
                <React.Fragment key={label}>
                  <dt className={MUTED}>{label}</dt>
                  <dd className="break-words">{value}</dd>
                </React.Fragment>
              ))}
            </dl>
          </Panel>
          {lists.answered.length ? (
            <Panel>
              <h2 className="mb-3 text-sm font-semibold">How they did by system</h2>
              <div className="grid gap-3.5 text-sm">
                {bySystem(lists.answered).map((s) => (
                  <div key={s.name}>
                    <div className="flex justify-between gap-3">
                      <span>{s.name}</span>
                      <span className="whitespace-nowrap font-semibold tabular-nums">
                        {s.right} of {s.answered}
                      </span>
                    </div>
                    <Bar value={s.right} of={s.answered} />
                  </div>
                ))}
              </div>
            </Panel>
          ) : null}
        </div>

        <div className={`${SURFACE} min-w-0 overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
            <h2 className="text-sm font-semibold">Questions</h2>
            {visitor.questions.length ? (
              <div className="flex flex-wrap gap-2" role="group" aria-label="Filter questions">
                <FilterButton
                  label="Answered"
                  count={lists.answered.length}
                  active={filter === "answered"}
                  onClick={() => setFilter("answered")}
                />
                <FilterButton
                  label="Wrong"
                  count={lists.wrong.length}
                  active={filter === "wrong"}
                  onClick={() => setFilter("wrong")}
                />
                <FilterButton
                  label="Not answered"
                  count={lists.skipped.length}
                  active={filter === "skipped"}
                  onClick={() => setFilter("skipped")}
                />
              </div>
            ) : null}
          </div>
          {shown.length === 0 ? (
            <p className={`border-t border-[color:var(--app-border)] p-10 text-center text-sm ${MUTED}`}>
              {visitor.status === "NOT_RECORDED"
                ? "This visit was before the software started recording what visitors do."
                : !visitor.questions.length
                  ? "They filled in the form but didn't start the sample."
                  : filter === "answered"
                    ? "They opened the sample but didn't answer a question."
                    : filter === "wrong"
                      ? "No wrong answers."
                      : "They answered every question."}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] border-collapse text-sm">
                <thead>
                  <tr>
                    <th className={`${TH} border-t`}>Question</th>
                    <th className={`${TH} border-t`}>System and topic</th>
                    <th className={`${TH} border-t`}>Their answer</th>
                    <th className={`${TH} border-t`}>Right answer</th>
                    <th className={`${TH} border-t`}>Time</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((q) => (
                    <tr key={q.questionId} className="border-t border-[color:var(--app-border)]">
                      <td className={`${TD} whitespace-nowrap font-medium tabular-nums`}>
                        {q.questionCode ? `#${q.questionCode}` : <span className={MUTED}>No Id</span>}
                      </td>
                      <td className={TD}>
                        <p>{q.systemName ?? "No system"}</p>
                        {q.topicName ? <p className={`mt-0.5 text-xs ${MUTED}`}>{q.topicName}</p> : null}
                      </td>
                      <td className={TD}>
                        {q.selected ? (
                          <span className={`${CHIP} ${q.isCorrect ? GREEN : RED}`}>
                            {q.selected} · {q.isCorrect ? "Right" : "Wrong"}
                          </span>
                        ) : (
                          <span className={MUTED}>–</span>
                        )}
                      </td>
                      <td className={TD}>{q.correctLabel ?? "–"}</td>
                      <td className={`${TD} whitespace-nowrap ${MUTED}`}>
                        {q.selected ? duration(q.seconds ?? 0) : "–"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </PageShell>
  );
}

function Bar({ value, of }: { value: number; of: number }) {
  return (
    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[color:var(--app-border)]" aria-hidden>
      <div
        className="h-full rounded-full bg-[color:var(--color-primary-500)]"
        style={{ width: `${of ? Math.round((value / of) * 100) : 0}%` }}
      />
    </div>
  );
}

function Loading({ text }: { text: string }) {
  return (
    <div className={`flex items-center justify-center p-12 text-sm ${MUTED}`}>
      <Loader2 className="mr-2 h-4 w-4 animate-spin" /> {text}
    </div>
  );
}

function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="p-10 text-center text-sm text-red-600 dark:text-red-400">
      {message}{" "}
      <button type="button" className="underline" onClick={onRetry}>
        Try again
      </button>
    </div>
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

const fullName = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`.trim();

function bySystem(questions: SampleVisitorDetail["questions"]) {
  const systems = new Map<string, { name: string; answered: number; right: number }>();
  for (const q of questions) {
    const name = q.systemName ?? "No system";
    const system = systems.get(name) ?? { name, answered: 0, right: 0 };
    system.answered += 1;
    if (q.isCorrect) system.right += 1;
    systems.set(name, system);
  }
  return [...systems.values()].sort(
    (a, b) => b.right / b.answered - a.right / a.answered || a.name.localeCompare(b.name),
  );
}

function duration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  if (total < 60) return `${total} s`;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (hours) return minutes ? `${hours} h ${minutes} min` : `${hours} h`;
  return total % 60 ? `${minutes} min ${total % 60} s` : `${minutes} min`;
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

async function downloadWorkbook(people: SampleVisitor[]) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  const font = { name: "Arial", size: 10 };
  const ws = wb.addWorksheet("Sample visitors");
  ws.columns = [16, 16, 32, 18, 16, 14, 10, 24, 12, 11, 9, 10, 9, 13, 20].map((width) => ({ width }));
  const head = ws.addRow([
    "First name",
    "Last name",
    "Email",
    "Contact number",
    "Graduating year",
    "Country",
    "Sample",
    "What they did",
    "Questions",
    "Answered",
    "Right",
    "Score %",
    "Visits",
    "Has account",
    "Last visit",
  ]);
  head.eachCell((cell) => {
    cell.font = { ...font, bold: true };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE4E4E7" } };
  });
  for (const p of people) {
    ws.addRow([
      p.firstName,
      p.lastName,
      p.email,
      p.phone ?? "",
      p.graduatingYear ?? "",
      p.country ?? "",
      PACKS[p.pack] ?? p.pack,
      STATUS[p.status].label,
      p.questionCount || "",
      p.questionCount ? p.answeredCount : "",
      p.questionCount ? p.correctCount : "",
      p.score ?? "",
      p.visits,
      p.hasAccount ? "Yes" : "No",
      formatWhen(p.lastVisitAt),
    ]).font = font;
  }
  ws.autoFilter = { from: "A1", to: `O${people.length + 1}` };
  ws.views = [{ state: "frozen", ySplit: 1 }];

  const blob = new Blob([await wb.xlsx.writeBuffer()], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  // en-CA writes the local date as 2026-12-31.
  a.download = `Sample-visitors-${new Date().toLocaleDateString("en-CA")}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
