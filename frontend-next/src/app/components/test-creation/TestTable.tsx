"use client";

import React from "react";
import { Button } from "@/shared/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import { MoreVertical, Play, BarChart3, FileText, ChevronRight } from "lucide-react";
import { cn } from "@/shared/utils/cn";
import { isOpenHiddenTest, isTestFinished, tutorModeLockReason } from "@/app/utils/test-completion";
import { type ColumnChoice, type OptionalColumn, columnClass } from "./test-table-columns";

export interface Test {
  id: string;
  score: number;
  name: string;
  date: string;
  mode: string;
  pool: string;
  subjects: string;
  systems: string;
  questionCount: number;
  /** Questions with a saved answer. */
  answeredCount: number;
  type?: string;
  timeLimit?: number | null;
  /** Set once the student has finished the test. */
  completedAt?: string | null;
  /** When the time of an open test runs out. */
  endsAt?: string | null;
}

interface TestTableProps {
  tests: Test[];
  columns: ColumnChoice;
  onResume?: (testId: string) => void;
  onViewResults?: (testId: string) => void;
  onViewAnalysis?: (testId: string) => void;
  onEditMode: (testId: string) => void;
  onDelete: (testId: string) => void;
}

const isInProgress = (t: Test) => t.questionCount > 0 && !isTestFinished(t);

/** Left behind when a new test was closed before its questions were saved. */
const isEmpty = (t: Test) => t.questionCount === 0;

function ScoreBadge({ test }: { test: Test }) {
  if (isEmpty(test)) {
    return (
      <span
        className="inline-flex items-center whitespace-nowrap rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 dark:bg-white/10 dark:text-slate-300"
        data-testid={`badge-score-${test.id}`}
      >
        No questions
      </span>
    );
  }
  if (isInProgress(test)) {
    return (
      <span
        className="inline-flex items-center whitespace-nowrap rounded-full bg-[rgba(var(--color-primary-500-rgb),0.12)] px-2.5 py-0.5 text-xs font-semibold text-primary-700 dark:text-primary-300"
        data-testid={`badge-score-${test.id}`}
        title={`${test.answeredCount} of ${test.questionCount} questions answered`}
      >
        In progress · {test.answeredCount}/{test.questionCount}
      </span>
    );
  }
  const tone =
    test.score > 90
      ? "bg-green-50 text-green-700 dark:bg-green-500/15 dark:text-green-300"
      : test.score > 80
        ? "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
        : "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300";
  return (
    <span
      className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums", tone)}
      data-testid={`badge-score-${test.id}`}
    >
      {test.score}%
    </span>
  );
}

/** A test with a clock keeps running while the student is away. */
function EndsAt({ test }: { test: Test }) {
  if (!test.endsAt || !isInProgress(test)) return null;
  return (
    <p className="mt-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">Time runs out {test.endsAt}</p>
  );
}

function TruncatedList({ value }: { value: string }) {
  return (
    <span className="block max-w-[16rem] truncate" title={value}>
      {value}
    </span>
  );
}

export function TestTable({
  tests,
  columns,
  onResume,
  onViewResults,
  onViewAnalysis,
  onEditMode,
  onDelete,
}: TestTableProps) {
  const col = (column: OptionalColumn) => columnClass(columns, column);
  const openTest = (t: Test) => {
    if (isEmpty(t)) return;
    if (isInProgress(t)) onResume?.(t.id);
    else onViewResults?.(t.id);
  };
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();

  const actions = (t: Test, compact = false) => {
    const modeLock = isEmpty(t) ? "This test has no questions" : tutorModeLockReason(t);
    return (
    <div className="flex items-center justify-end gap-1" onClick={stop}>
      {!isEmpty(t) && !t.completedAt && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onResume?.(t.id)}
          className="text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
          data-testid={`button-resume-${t.id}`}
          title="Resume"
        >
          <Play className={cn("h-4 w-4", !compact && "xl:mr-1")} />
          <span className={compact ? "ml-1" : "sr-only xl:not-sr-only"}>Resume</span>
        </Button>
      )}
      {/* An open exam has nothing to show until it is finished. */}
      {!isEmpty(t) && !isOpenHiddenTest(t) && (
      <>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => onViewResults?.(t.id)}
        className="text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
        data-testid={`button-results-${t.id}`}
        title="Results"
      >
        <FileText className={cn("h-4 w-4", !compact && "xl:mr-1")} />
        <span className={compact ? "ml-1" : "sr-only xl:not-sr-only"}>Results</span>
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => onViewAnalysis?.(t.id)}
        className="text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
        data-testid={`button-analysis-${t.id}`}
        title="Analysis"
      >
        <BarChart3 className={cn("h-4 w-4", !compact && "xl:mr-1")} />
        <span className={compact ? "ml-1" : "sr-only xl:not-sr-only"}>Analysis</span>
      </Button>
      </>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="sm" data-testid={`button-menu-${t.id}`} aria-label="More actions">
            <MoreVertical className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="border-slate-200/90 bg-white dark:border-white/10 dark:bg-zinc-950">
          <DropdownMenuItem
            className="flex-col items-start gap-0 text-gray-900 dark:text-slate-200"
            disabled={modeLock !== null}
            onSelect={() => onEditMode(t.id)}
            data-testid={`menu-edit-mode-${t.id}`}
          >
            Edit Test Mode
            {modeLock && <span className="text-xs">{modeLock}</span>}
          </DropdownMenuItem>
          <DropdownMenuItem
            className="text-gray-900 dark:text-slate-200"
            onSelect={() => navigator.clipboard?.writeText(t.id)}
          >
            Copy Test ID
          </DropdownMenuItem>
          <DropdownMenuItem
            className="text-destructive dark:text-red-400"
            onSelect={() => onDelete(t.id)}
            data-testid={`menu-delete-${t.id}`}
          >
            Delete Test
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
    );
  };

  const shell =
    "overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-sm dark:border-white/10 dark:bg-white/5 dark:backdrop-blur-md";

  if (tests.length === 0) {
    return (
      <div className={cn(shell, "py-10 text-center text-sm text-slate-500 dark:text-slate-400")}>No tests match your search</div>
    );
  }

  return (
    <>
      {/* Phones: one card per test */}
      <ul className="space-y-3 md:hidden" data-testid="tests-cards">
        {tests.map((t) => (
          <li key={t.id} className={shell} data-testid={`row-test-${t.id}`}>
            <button type="button" onClick={() => openTest(t)} className="block w-full px-4 pb-2 pt-3.5 text-left">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-900 dark:text-white" data-testid={`text-name-${t.id}`}>
                    {t.name}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {t.date} · {t.mode} · {t.questionCount} Qs
                  </p>
                  <EndsAt test={t} />
                </div>
                <ScoreBadge test={t} />
              </div>
              <p className="mt-2 truncate text-xs text-slate-600 dark:text-slate-300" title={t.systems}>
                {t.subjects} · {t.systems}
              </p>
            </button>
            <div className="border-t border-slate-100 px-2 py-1.5 dark:border-white/10">{actions(t, true)}</div>
          </li>
        ))}
      </ul>

      {/* Tablet and up: table with the actions pinned to the right */}
      <div className={cn(shell, "hidden md:block dark:bg-zinc-900 dark:backdrop-blur-none")}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-white/10 dark:bg-zinc-800 dark:text-slate-400">
                <th className={cn("px-4 py-3", col("score"))}>Score</th>
                <th className="px-4 py-3">Test</th>
                <th className={cn("px-4 py-3", col("pool"))}>Q. pool</th>
                <th className={cn("px-4 py-3", col("subjects"))}>Subjects</th>
                <th className={cn("px-4 py-3", col("systems"))}>Systems</th>
                <th className={cn("px-4 py-3 text-right", col("questions"))}># Qs</th>
                <th className="sticky right-0 bg-slate-50 px-4 py-3 text-right dark:bg-zinc-800">Actions</th>
              </tr>
            </thead>
            <tbody>
              {tests.map((t) => (
                <tr
                  key={t.id}
                  onClick={() => openTest(t)}
                  className="group cursor-pointer border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-white/5 dark:hover:bg-zinc-800"
                  data-testid={`row-test-${t.id}`}
                >
                  <td className={cn("whitespace-nowrap px-4 py-3", col("score"))}>
                    <ScoreBadge test={t} />
                  </td>
                  <td className="px-4 py-3">
                    <p className="whitespace-nowrap font-medium text-slate-900 dark:text-white" data-testid={`text-name-${t.id}`}>
                      {t.name}
                    </p>
                    <p className="whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">
                      {t.date} · {t.mode}
                    </p>
                    <EndsAt test={t} />
                  </td>
                  <td className={cn("whitespace-nowrap px-4 py-3 text-slate-700 dark:text-slate-300", col("pool"))}>{t.pool}</td>
                  <td className={cn("px-4 py-3 text-slate-700 dark:text-slate-300", col("subjects"))}>
                    <TruncatedList value={t.subjects} />
                    {/* Stands in for the Systems column where that is left out for lack of space. */}
                    {columns.systems === undefined && (
                      <span className="block max-w-[16rem] truncate text-xs text-slate-500 dark:text-slate-400 xl:hidden" title={t.systems}>
                        {t.systems}
                      </span>
                    )}
                  </td>
                  <td className={cn("px-4 py-3 text-slate-700 dark:text-slate-300", col("systems"))}>
                    <TruncatedList value={t.systems} />
                  </td>
                  <td className={cn("px-4 py-3 text-right tabular-nums text-slate-700 dark:text-slate-300", col("questions"))}>{t.questionCount}</td>
                  <td className="sticky right-0 bg-white px-2 py-2 group-hover:bg-slate-50 dark:bg-zinc-900 dark:group-hover:bg-zinc-800">
                    {actions(t)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="hidden items-center gap-1 text-xs text-slate-500 dark:text-slate-400 md:flex">
        <ChevronRight className="h-3.5 w-3.5" /> Click a test to resume it, or to see its results once finished.
      </p>
    </>
  );
}
