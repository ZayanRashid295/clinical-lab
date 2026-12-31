import React, { useCallback, useEffect, useMemo, useState, useRef } from "react";
import { Download, Loader2, RefreshCw, Search, X } from "lucide-react";
import { QuestionsService } from "@/app/services/questions/questions.service";
import { CategoriesService } from "@/app/services/categories/categories.service";
import type { Question } from "@/app/types/question";
import { questionIdOf } from "@/app/utils/question-tags";
import { PageHeader, PageShell, StatTile } from "@/shared/ui/page";
import { Button } from "@/shared/ui/button";
import { isAdminUser } from "@/app/utils/is-admin-user";
import { useToast } from "@/shared/ui/use-toast";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";

interface NamedItem {
  id: string;
  name: string;
}

/** One question, flattened to the columns the inventory shows. */
interface InventoryRow {
  id: string;
  /** Printed in the source file, "" when the question has none. */
  questionId: string;
  /** Main category first, then the additional ones. */
  categories: NamedItem[];
  system: string;
  topic: string;
  subtopic: string;
  title: string;
  active: boolean;
  demo: boolean;
}

/** One System / Topic / Subtopic line of the counts table. */
interface CountRow {
  system: string;
  topic: string;
  subtopic: string;
  count: number;
}

type YesNoFilter = "all" | "yes" | "no";

const NONE = "(none)";
const PAGE_SIZE = 100;
const SURFACE =
  "rounded-xl border border-[color:var(--app-border)] bg-[color:var(--app-surface)]";
const CONTROL =
  "h-9 rounded-lg border border-[color:var(--app-border)] bg-[color:var(--app-surface)] px-3 text-sm text-[color:var(--app-text)] outline-none focus:ring-2 focus:ring-[rgba(var(--color-primary-500-rgb),0.35)]";
const TH =
  "sticky top-0 z-10 border-b border-[color:var(--app-border)] bg-[color:var(--app-elevated)] px-4 py-2.5 text-left text-xs font-medium text-[color:var(--app-muted)] dark:bg-[#1f1f23]";
const TD = "px-4 py-2.5 align-top";

/** Strip HTML tags so a stem can stand in for a missing title. */
function plainText(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Questions hang off one combined topic such as
 * "Acute Coronary Syndrome (ACS) - Complications of ACS" with no subtopic.
 * Split it at the first dash into topic and subtopic, as the original
 * "MCQs for Launching" sheet did.
 */
function splitTopic(name: string): [string, string] {
  const cut = (i: number, len: number): [string, string] => [
    name.slice(0, i).trim(),
    name.slice(i + len).trim(),
  ];
  // A dash with spaces on both sides is always the separator.
  const spaced = /\s[-\u2013]\s/.exec(name);
  if (spaced) return cut(spaced.index, spaced[0].length);
  // Otherwise the first dash that is not part of a word, so "COVID-19" and
  // "Post-Exposure" stay whole while "Chest Pain-DDX" still splits.
  const re = /\s*[-\u2013]\s*/g;
  for (let m = re.exec(name); m; m = re.exec(name)) {
    if (m.index === 0) continue;
    const tight = m[0].length === 1;
    const next = name.charAt(m.index + 1);
    const prevWord = /([A-Za-z]+)$/.exec(name.slice(0, m.index))?.[1]?.toLowerCase() ?? "";
    if (tight && (/\d/.test(next) || WORD_PREFIXES.has(prevWord))) continue;
    return cut(m.index, m[0].length);
  }
  return [name, ""];
}

const WORD_PREFIXES = new Set([
  "post", "pre", "non", "anti", "co", "self", "re", "multi", "sub", "inter", "intra", "semi", "x",
]);

function toRow(q: Question): InventoryRow {
  const anyQ = q as Question & {
    category?: NamedItem | null;
    additionalCategories?: Array<{ category: NamedItem }>;
    system?: { name?: string } | null;
    topic?: { name?: string } | null;
    subtopic?: { name?: string } | null;
    isDemo?: boolean;
    title?: string | null;
  };
  const title = anyQ.title?.trim() || plainText(q.question ?? "").slice(0, 140);
  let topic = anyQ.topic?.name?.trim() || "";
  let subtopic = anyQ.subtopic?.name?.trim() || "";
  if (topic && !subtopic) [topic, subtopic] = splitTopic(topic);
  return {
    id: q.id,
    questionId: questionIdOf(q),
    categories: [
      ...(anyQ.category ? [anyQ.category] : []),
      ...(anyQ.additionalCategories ?? []).map((link) => link.category),
    ],
    system: anyQ.system?.name?.trim() || NONE,
    topic: topic || NONE,
    subtopic: subtopic || NONE,
    title,
    active: q.isActive !== false,
    demo: anyQ.isDemo === true,
  };
}

const categoryNames = (r: InventoryRow) => r.categories.map((c) => c.name).join(", ");

const byText = (a: string, b: string) =>
  a === NONE ? 1 : b === NONE ? -1 : a.localeCompare(b, undefined, { sensitivity: "base" });

function sortRows(rows: InventoryRow[]): InventoryRow[] {
  return [...rows].sort(
    (a, b) =>
      byText(a.system, b.system) ||
      byText(a.topic, b.topic) ||
      byText(a.subtopic, b.subtopic) ||
      byText(a.questionId || NONE, b.questionId || NONE) ||
      a.title.localeCompare(b.title)
  );
}

function countRows(rows: InventoryRow[]): CountRow[] {
  const map = new Map<string, CountRow>();
  for (const r of rows) {
    const key = `${r.system}\u0000${r.topic}\u0000${r.subtopic}`;
    const hit = map.get(key);
    if (hit) hit.count += 1;
    else map.set(key, { system: r.system, topic: r.topic, subtopic: r.subtopic, count: 1 });
  }
  return [...map.values()].sort(
    (a, b) => byText(a.system, b.system) || byText(a.topic, b.topic) || byText(a.subtopic, b.subtopic)
  );
}

function uniq(values: string[]): string[] {
  return [...new Set(values)].sort(byText);
}

/** Builds the same two-tab workbook as the "MCQs for Launching" sheet. */
async function downloadWorkbook(counts: CountRow[], rows: InventoryRow[], label: string) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  const font = { name: "Arial", size: 10 };
  const headFont = { ...font, bold: true };
  const headFill = {
    type: "pattern" as const,
    pattern: "solid" as const,
    fgColor: { argb: "FFE4E4E7" },
  };

  // Tab 1: counts with a merged-looking system total per system.
  const ws = wb.addWorksheet("MCQs for Launching");
  ws.columns = [{ width: 34 }, { width: 38 }, { width: 46 }, { width: 12 }, { width: 14 }];
  ws.addRow([label]).font = { ...font, bold: true, size: 13 };
  const head = ws.addRow(["System", "Topic", "Subtopic", "Questions", "System total"]);
  head.eachCell((c) => {
    c.font = headFont;
    c.fill = headFill;
  });

  let i = 0;
  while (i < counts.length) {
    const system = counts[i].system;
    let j = i;
    while (j < counts.length && counts[j].system === system) j++;
    const first = ws.rowCount + 1;
    let lastTopic = "";
    for (let k = i; k < j; k++) {
      const c = counts[k];
      const row = ws.addRow([
        k === i ? c.system : "",
        c.topic !== lastTopic ? c.topic : "",
        c.subtopic,
        c.count,
        k === i ? { formula: `SUM(D${first}:D${first + (j - i) - 1})` } : "",
      ]);
      row.font = font;
      if (k === i) row.getCell(1).font = headFont;
      lastTopic = c.topic;
    }
    i = j;
  }
  const total = ws.addRow(["Total", "", "", { formula: `SUM(D3:D${ws.rowCount})` }, ""]);
  total.font = headFont;

  // Tab 2: every question.
  const all = wb.addWorksheet("All questions");
  all.columns = [
    { width: 6 },
    { width: 13 },
    { width: 30 },
    { width: 34 },
    { width: 40 },
    { width: 60 },
    { width: 8 },
    { width: 8 },
    { width: 24 },
  ];
  const h2 = all.addRow(["#", "Question ID", "System", "Topic", "Subtopic", "Question title", "Active", "Demo", "Categories"]);
  h2.eachCell((c) => {
    c.font = headFont;
    c.fill = headFill;
  });
  rows.forEach((r, n) => {
    all.addRow([n + 1, r.questionId, r.system, r.topic, r.subtopic, r.title, r.active ? "Yes" : "No", r.demo ? "Yes" : "No", categoryNames(r)]).font = font;
  });
  all.autoFilter = { from: "A1", to: `I${rows.length + 1}` };
  all.views = [{ state: "frozen", ySplit: 1 }];

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Question-inventory-${new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function QuestionInventoryContent() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  useEffect(() => setAllowed(isAdminUser()), []);
  if (allowed === null) return null;
  if (!allowed) {
    return (
      <PageShell>
        <PageHeader title="Question Inventory" description="This page is only available to admins." />
      </PageShell>
    );
  }
  return <QuestionInventory />;
}

function QuestionInventory() {
  const service = useMemo(() => new QuestionsService(), []);
  const [rows, setRows] = useState<InventoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState<{ loaded: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const { toast } = useToast();
  const [categories, setCategories] = useState<NamedItem[]>([]);
  const [category, setCategory] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [targetCategory, setTargetCategory] = useState("");
  const [assigning, setAssigning] = useState(false);
  const [system, setSystem] = useState("");
  const [topic, setTopic] = useState("");
  const [subtopic, setSubtopic] = useState("");
  const [active, setActive] = useState<YesNoFilter>("all");
  const [demo, setDemo] = useState<YesNoFilter>("all");
  const [search, setSearch] = useState("");
  const [view, setView] = useState<"counts" | "questions">("counts");

  /** Only the latest full load may fill the list. */
  const latest = useRef(0);

  /** `quiet` keeps the list on the page while loading, and when it fails. */
  const load = useCallback(async (quiet = false) => {
    const request = quiet ? latest.current : ++latest.current;
    if (!quiet) {
      setLoading(true);
      setError(null);
      setProgress(null);
    }
    try {
      const out: InventoryRow[] = [];
      let page = 1;
      let totalPages = 1;
      do {
        const res = await service.getQuestions({
          page,
          limit: PAGE_SIZE,
          summary: true,
          sortBy: "createdAt",
          sortOrder: "asc",
        });
        const data = Array.isArray(res) ? res : res.data;
        out.push(...data.map(toRow));
        if (Array.isArray(res)) break;
        totalPages = res.pagination?.totalPages ?? 1;
        if (request !== latest.current) return;
        if (!quiet) setProgress({ loaded: out.length, total: res.pagination?.total ?? out.length });
        page += 1;
      } while (page <= totalPages);
      if (request !== latest.current) return;
      setRows(sortRows(out));
      setError(null);
    } catch (e) {
      if (!quiet) setError(e instanceof Error ? e.message : "Could not load questions.");
    } finally {
      if (!quiet) setLoading(false);
    }
  }, [service]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadCategories = useCallback(
    () =>
      new CategoriesService()
        .getCategories({ status: "ACTIVE", listAll: true })
        .then((res) => setCategories(Array.isArray(res) ? res : res.data))
        .catch((e) => console.error("Could not load categories:", e)),
    []
  );

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  // This page holds the whole question bank, so it is loaded less often than others.
  useAutoRefresh(() => Promise.all([load(true), loadCategories()]), {
    every: 120_000,
    enabled: !loading && !assigning && !exporting,
  });

  // Options narrow as the parent filter is chosen.
  const systems = useMemo(() => uniq(rows.map((r) => r.system)), [rows]);
  const topics = useMemo(
    () => uniq(rows.filter((r) => !system || r.system === system).map((r) => r.topic)),
    [rows, system]
  );
  const subtopics = useMemo(
    () =>
      uniq(
        rows
          .filter((r) => (!system || r.system === system) && (!topic || r.topic === topic))
          .map((r) => r.subtopic)
      ),
    [rows, system, topic]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (!category || r.categories.some((c) => c.id === category)) &&
        (!system || r.system === system) &&
        (!topic || r.topic === topic) &&
        (!subtopic || r.subtopic === subtopic) &&
        (active === "all" || r.active === (active === "yes")) &&
        (demo === "all" || r.demo === (demo === "yes")) &&
        (!q ||
          r.questionId.startsWith(q) ||
          r.title.toLowerCase().includes(q) ||
          r.system.toLowerCase().includes(q) ||
          r.subtopic.toLowerCase().includes(q) ||
          r.topic.toLowerCase().includes(q))
    );
  }, [rows, category, system, topic, subtopic, active, demo, search]);

  const counts = useMemo(() => countRows(filtered), [filtered]);
  const systemTotals = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of counts) m.set(c.system, (m.get(c.system) ?? 0) + c.count);
    return m;
  }, [counts]);

  const stats = useMemo(
    () => ({
      questions: filtered.length,
      systems: new Set(filtered.map((r) => r.system)).size,
      topics: new Set(filtered.map((r) => `${r.system}|${r.topic}`)).size,
      subtopics: counts.length,
    }),
    [filtered, counts]
  );

  // Only questions that are on screen can be changed.
  const selectedRows = useMemo(() => filtered.filter((r) => selected.has(r.id)), [filtered, selected]);
  const allSelected = filtered.length > 0 && selectedRows.length === filtered.length;
  const toggleRow = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const onAssign = async (action: "add" | "remove") => {
    const target = categories.find((c) => c.id === targetCategory);
    if (!target) return;
    setAssigning(true);
    try {
      const result = await service.assignCategory(selectedRows.map((r) => r.id), target.id, action);
      const unchanged = selectedRows.length - result.changed;
      const questions = `${result.changed} question${result.changed === 1 ? "" : "s"}`;
      const reason =
        action === "add"
          ? `${unchanged} already in ${target.name}.`
          : `${unchanged} left as they were: ${target.name} is their main category, or they were not in it.`;
      toast({
        title: action === "add" ? `${questions} added to ${target.name}` : `${questions} removed from ${target.name}`,
        description: unchanged > 0 ? reason : undefined,
      });
      setSelected(new Set());
      await load();
    } catch (e) {
      toast({
        title: "Nothing was changed",
        description: e instanceof Error ? e.message : "Try again.",
        variant: "destructive",
      });
    } finally {
      setAssigning(false);
    }
  };

  const anyFilter = category || system || topic || subtopic || active !== "all" || demo !== "all" || search;
  const clearFilters = () => {
    setCategory("");
    setSystem("");
    setTopic("");
    setSubtopic("");
    setActive("all");
    setDemo("all");
    setSearch("");
  };

  const onExport = async () => {
    setExporting(true);
    try {
      const label = anyFilter
        ? `MCQs for Launching (filtered${system ? `: ${system}` : ""})`
        : "MCQs for Launching";
      await downloadWorkbook(counts, filtered, label);
    } finally {
      setExporting(false);
    }
  };

  return (
    <PageShell>
      <PageHeader
        title="Question Inventory"
        description="Every question by system, topic and subtopic, live from the question bank."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
              <RefreshCw className={`mr-1.5 h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button size="sm" onClick={() => void onExport()} disabled={loading || exporting || filtered.length === 0}>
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

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile label="Questions" value={loading ? "…" : stats.questions.toLocaleString()} />
        <StatTile label="Systems" value={loading ? "…" : stats.systems} />
        <StatTile label="Topics" value={loading ? "…" : stats.topics} />
        <StatTile label="Subtopics" value={loading ? "…" : stats.subtopics} />
      </div>

      {/* Filters */}
      <div className={`${SURFACE} mt-6 flex flex-wrap items-end gap-3 p-4`}>
        <Filter label="Category">
          <select className={`${CONTROL} w-44`} value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Filter>
        <Filter label="System">
          <select
            className={`${CONTROL} w-56`}
            value={system}
            onChange={(e) => {
              setSystem(e.target.value);
              setTopic("");
              setSubtopic("");
            }}
          >
            <option value="">All systems</option>
            {systems.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </Filter>
        <Filter label="Topic">
          <select
            className={`${CONTROL} w-56`}
            value={topic}
            onChange={(e) => {
              setTopic(e.target.value);
              setSubtopic("");
            }}
          >
            <option value="">All topics</option>
            {topics.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </Filter>
        <Filter label="Subtopic">
          <select className={`${CONTROL} w-56`} value={subtopic} onChange={(e) => setSubtopic(e.target.value)}>
            <option value="">All subtopics</option>
            {subtopics.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </Filter>
        <Filter label="Active">
          <select className={`${CONTROL} w-28`} value={active} onChange={(e) => setActive(e.target.value as YesNoFilter)}>
            <option value="all">All</option>
            <option value="yes">Yes</option>
            <option value="no">No</option>
          </select>
        </Filter>
        <Filter label="Demo">
          <select className={`${CONTROL} w-28`} value={demo} onChange={(e) => setDemo(e.target.value as YesNoFilter)}>
            <option value="all">All</option>
            <option value="yes">Yes</option>
            <option value="no">No</option>
          </select>
        </Filter>
        <Filter label="Search">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[color:var(--app-muted)]" />
            <input
              className={`${CONTROL} w-60 pl-8`}
              placeholder="Question ID, title, system or topic"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </Filter>
        {anyFilter ? (
          <Button variant="ghost" size="sm" onClick={clearFilters} className="mb-0.5">
            <X className="mr-1 h-4 w-4" /> Clear
          </Button>
        ) : null}
      </div>

      {/* View switch */}
      <div className="mt-6 flex items-center justify-between gap-3">
        <div
          className="inline-flex rounded-lg border border-[color:var(--app-border)] bg-[color:var(--app-surface)] p-1"
          role="tablist"
        >
          {(
            [
              ["counts", "Counts by subtopic"],
              ["questions", "All questions"],
            ] as const
          ).map(([key, text]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={view === key}
              onClick={() => setView(key)}
              className={
                "rounded-md px-3 py-1 text-sm font-medium transition-colors " +
                (view === key
                  ? "bg-[color:var(--app-elevated)] text-[color:var(--app-text)] ring-1 ring-[color:var(--app-border)] dark:bg-white/10"
                  : "text-[color:var(--app-muted)] hover:text-[color:var(--app-text)]")
              }
            >
              {text}
            </button>
          ))}
        </div>
        {loading && progress ? (
          <span className="text-xs text-[color:var(--app-muted)]">
            Loading {progress.loaded} of {progress.total}…
          </span>
        ) : null}
      </div>

      {view === "questions" && !loading && !error ? (
        <div className={`${SURFACE} mt-3 flex flex-wrap items-center gap-3 px-4 py-3 text-sm`}>
          <span className="font-medium tabular-nums">
            {selectedRows.length === 0
              ? "Tick questions to add them to another category"
              : `${selectedRows.length} selected`}
          </span>
          <select
            aria-label="Category to add to or remove from"
            className={`${CONTROL} ml-auto w-48`}
            value={targetCategory}
            onChange={(e) => setTargetCategory(e.target.value)}
          >
            <option value="">Choose a category</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            disabled={assigning || !targetCategory || selectedRows.length === 0}
            onClick={() => void onAssign("add")}
          >
            {assigning ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
            Add to category
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={assigning || !targetCategory || selectedRows.length === 0}
            onClick={() => void onAssign("remove")}
          >
            Remove from category
          </Button>
        </div>
      ) : null}

      <div className={`${SURFACE} mt-3 overflow-hidden`}>
        {error ? (
          <div className="p-10 text-center text-sm text-red-600 dark:text-red-400">
            {error}{" "}
            <button type="button" className="underline" onClick={() => void load()}>
              Try again
            </button>
          </div>
        ) : loading ? (
          <div className="flex items-center justify-center p-12 text-sm text-[color:var(--app-muted)]">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading questions…
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-[color:var(--app-muted)]">
            No questions match these filters.
          </div>
        ) : view === "counts" ? (
          <div className="max-h-[65vh] overflow-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr>
                  <th className={TH}>System</th>
                  <th className={TH}>Topic</th>
                  <th className={TH}>Subtopic</th>
                  <th className={`${TH} text-right`}>Questions</th>
                  <th className={`${TH} text-right`}>System total</th>
                </tr>
              </thead>
              <tbody>
                {counts.map((c, idx) => {
                  const prev = counts[idx - 1];
                  const newSystem = !prev || prev.system !== c.system;
                  const newTopic = newSystem || prev.topic !== c.topic;
                  return (
                    <tr
                      key={`${c.system}|${c.topic}|${c.subtopic}`}
                      className={
                        newSystem && idx > 0
                          ? "border-t-2 border-[color:var(--app-border)]"
                          : "border-t border-[color:var(--app-border)]"
                      }
                    >
                      <td className={`${TD} font-medium`}>
                        {newSystem ? (
                          <button
                            type="button"
                            className="text-left hover:underline"
                            onClick={() => {
                              setSystem(c.system);
                              setTopic("");
                              setSubtopic("");
                            }}
                          >
                            {c.system}
                          </button>
                        ) : null}
                      </td>
                      <td className={TD}>{newTopic ? c.topic : null}</td>
                      <td className={`${TD} text-[color:var(--app-muted)]`}>{c.subtopic}</td>
                      <td className={`${TD} text-right tabular-nums`}>
                        <button
                          type="button"
                          className="hover:underline"
                          title="Show these questions"
                          onClick={() => {
                            setSystem(c.system);
                            setTopic(c.topic);
                            setSubtopic(c.subtopic);
                            setView("questions");
                          }}
                        >
                          {c.count}
                        </button>
                      </td>
                      <td className={`${TD} text-right font-semibold tabular-nums`}>
                        {newSystem ? systemTotals.get(c.system) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-[color:var(--app-border)] bg-[color:var(--app-elevated)] dark:bg-white/5">
                  <td className={`${TD} font-semibold`} colSpan={3}>
                    Total
                  </td>
                  <td className={`${TD} text-right font-semibold tabular-nums`}>{filtered.length}</td>
                  <td className={TD} />
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <div className="max-h-[65vh] overflow-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr>
                  <th className={`${TH} w-10`}>
                    <input
                      type="checkbox"
                      aria-label="Select all questions shown"
                      className="h-4 w-4 align-middle"
                      checked={allSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = selectedRows.length > 0 && !allSelected;
                      }}
                      onChange={() => setSelected(allSelected ? new Set() : new Set(filtered.map((r) => r.id)))}
                    />
                  </th>
                  <th className={`${TH} w-12`}>#</th>
                  <th className={`${TH} whitespace-nowrap`}>Question ID</th>
                  <th className={TH}>System</th>
                  <th className={TH}>Topic</th>
                  <th className={TH}>Subtopic</th>
                  <th className={TH}>Question title</th>
                  <th className={TH}>Categories</th>
                  <th className={TH}>Active</th>
                  <th className={TH}>Demo</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r, n) => (
                  <tr key={r.id} className="border-t border-[color:var(--app-border)]">
                    <td className={TD}>
                      <input
                        type="checkbox"
                        aria-label={`Select ${r.title}`}
                        className="h-4 w-4 align-middle"
                        checked={selected.has(r.id)}
                        onChange={() => toggleRow(r.id)}
                      />
                    </td>
                    <td className={`${TD} tabular-nums text-[color:var(--app-muted)]`}>{n + 1}</td>
                    <td className={`${TD} tabular-nums`}>{r.questionId || "-"}</td>
                    <td className={TD}>{r.system}</td>
                    <td className={TD}>{r.topic}</td>
                    <td className={`${TD} text-[color:var(--app-muted)]`}>{r.subtopic}</td>
                    <td className={TD}>{r.title}</td>
                    <td className={TD}>{categoryNames(r) || NONE}</td>
                    <td className={TD}>
                      <YesNo value={r.active} />
                    </td>
                    <td className={TD}>
                      <YesNo value={r.demo} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </PageShell>
  );
}

function Filter({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs font-medium text-[color:var(--app-muted)]">{label}</span>
      {children}
    </label>
  );
}

function YesNo({ value }: { value: boolean }) {
  return (
    <span className={value ? "text-[color:var(--app-text)]" : "text-[color:var(--app-muted)]"}>
      {value ? "Yes" : "No"}
    </span>
  );
}
