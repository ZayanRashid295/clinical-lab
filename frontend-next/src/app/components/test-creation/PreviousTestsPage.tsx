"use client";

import React, { useCallback, useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { type Test, TestTable } from "./TestTable";
import { openTestUrl } from "@/app/utils/test-completion";
import { dateTime, modeLabel } from "@/app/utils/test-labels";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import { Search, SlidersHorizontal } from "lucide-react";
import { DeleteTestDialog, EditTestModeDialog } from "./PreviousTestDialogs";
import {
  type ColumnChoice,
  OPTIONAL_COLUMNS,
  isColumnShown,
  loadColumnChoice,
  saveColumnChoice,
} from "./test-table-columns";
import { Skeleton } from "@/shared/ui/skeleton";
import { QuestionPapersService } from "@/app/services/assessments/question-papers.service";
import { authService } from "@/shared/services/auth.service";
import { poolFromDescription } from "@/app/utils/question-pool";
import type { QuestionPaper } from "@/app/types/assessment";
import { APP_PAGE_PADDING, APP_PAGE_SHELL } from "@/app/config/app-shell";
import { cn } from "@/shared/utils/cn";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";

const questionPapersService = new QuestionPapersService();

function toTest(paper: QuestionPaper): Test {
  const questionCount = paper._count?.questionPaperQuestions ?? paper.totalQuestions ?? 0;
  return {
    id: paper.id,
    // The server sends no count of right answers while an exam is open.
    score: questionCount > 0 ? Math.round(((paper.correctCount ?? 0) / questionCount) * 100) : 0,
    name: paper.name,
    date: dateTime(paper.createdAt),
    mode: modeLabel(paper.type, paper.timeLimit),
    pool: poolFromDescription(paper.description) ?? "—",
    subjects: paper.subjects?.join(", ") || "—",
    systems: paper.systems?.join(", ") || "—",
    questionCount,
    answeredCount: paper.answeredCount ?? 0,
    type: paper.type,
    timeLimit: paper.timeLimit,
    completedAt: paper.completedAt,
    endsAt: paper.endsAt ? dateTime(paper.endsAt) : null,
  };
}

export default function PreviousTestsPage() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [tests, setTests] = useState<Test[]>([]);
  const [pageSize, setPageSize] = useState(10);
  const [requestedPage, setPage] = useState(1);
  const [columns, setColumns] = useState<ColumnChoice>({});
  /** Counts changes made here, so that a list asked for before them is not shown. */
  const changes = useRef(0);
  const [openDialog, setOpenDialog] = useState<{ kind: "mode" | "delete"; testId: string } | null>(null);

  useEffect(() => setColumns(loadColumnChoice()), []);

  /** `quiet` keeps what is on the page while loading, and when it fails. */
  const load = useCallback(async (quiet = false) => {
    const before = changes.current;
    if (!quiet) {
      setIsLoading(true);
      setLoadFailed(false);
    }
    try {
      const user = authService.getCurrentUser();
      if (!user?.id) {
        setLoadFailed(true);
        return;
      }
      const papers = await questionPapersService.getAllQuestionPapers({ userId: user.id, status: "ACTIVE" });
      if (before !== changes.current) return;
      setTests(papers.map(toTest));
      setLoadFailed(false);
    } catch (error) {
      console.error("Failed to fetch tests:", error);
      if (!quiet) setLoadFailed(true);
    } finally {
      if (!quiet) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useAutoRefresh(() => load(true), { every: 60_000, enabled: !openDialog });

  const filteredTests = useMemo(() => {
    const words = searchQuery.toLowerCase().split(/\s+/).filter(Boolean);
    return tests.filter((t) => {
      const text = [t.name, t.date, t.mode, t.pool, t.subjects, t.systems].join(" ").toLowerCase();
      return words.every((word) => text.includes(word));
    });
  }, [tests, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredTests.length / pageSize));
  // Deleting the only test on the last page leaves that page empty.
  const page = Math.min(requestedPage, totalPages);
  const firstIndex = (page - 1) * pageSize;
  const visibleTests = filteredTests.slice(firstIndex, firstIndex + pageSize);

  if (isLoading) {
    return (
      <div
        className={cn(APP_PAGE_SHELL, APP_PAGE_PADDING, "space-y-6")}
        data-testid="page-previous-tests"
      >
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[color:var(--app-text)]">Previous Tests</h1>
          <p className="mt-1 text-sm text-[color:var(--app-muted)]">
            Resume a test in progress, or open its results and analysis.
          </p>
        </div>
        <Skeleton className="h-10 w-full bg-muted dark:bg-white/10" />
        <Skeleton className="h-64 w-full bg-muted dark:bg-white/10" />
      </div>
    );
  }

  const handleResume = (id: string) => {
    // Use window.location to ensure full navigation with query params
    // This ensures the route is properly matched and query params are preserved
    const url = openTestUrl(id, tests.find((t) => t.id === id)?.type);
    window.location.href = url;
  };

  const handleViewResults = (id: string) => {
    router.push(`/test-results/${id}`);
  };

  const handleViewAnalysis = (id: string) => {
    router.push(`/test-analysis/${id}`);
  };

  const handleColumnChange = (choice: ColumnChoice) => {
    const next = { ...columns, ...choice };
    setColumns(next);
    saveColumnChoice(next);
  };

  const handleSaveMode = async (id: string, tutor: boolean) => {
    const type = tutor ? "practice" : "exam";
    const saved = (await questionPapersService.updateQuestionPaper(id, { type })) as { type?: string };
    // The server keeps the old mode when it can't be changed any more.
    if (saved.type !== type) throw new Error("The mode of this test can no longer be changed");
    changes.current++;
    setTests((prev) =>
      prev.map((t) => (t.id === id ? { ...t, type, timeLimit: null, mode: modeLabel(type) } : t))
    );
  };

  const handleDelete = async (id: string) => {
    await questionPapersService.delete(id);
    changes.current++;
    setTests((prev) => prev.filter((t) => t.id !== id));
  };

  const dialogTest = openDialog && tests.find((t) => t.id === openDialog.testId);
  const closeDialog = () => setOpenDialog(null);

  return (
    <div className={cn(APP_PAGE_SHELL, APP_PAGE_PADDING, "space-y-6")} data-testid="page-previous-tests">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[color:var(--app-text)]">Previous Tests</h1>
        <p className="mt-1 text-sm text-[color:var(--app-muted)]">
          Resume a test in progress, or open its results and analysis.
        </p>
      </div>

      <div className="flex flex-col gap-4 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground dark:text-slate-500" />
          <Input
            placeholder="Search by name, date, mode or system..."
            aria-label="Search tests"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            className="border-slate-200/90 bg-white pl-9 text-gray-900 dark:border-white/10 dark:bg-white/5 dark:text-slate-100"
            data-testid="input-search-tests"
          />
        </div>
        <div className="flex gap-2">
          <Select
            value={String(pageSize)}
            onValueChange={(value) => {
              setPageSize(Number(value));
              setPage(1);
            }}
          >
            <SelectTrigger
              className="w-[180px] border-slate-200/90 bg-white text-gray-900 dark:border-white/10 dark:bg-white/5 dark:text-slate-100"
              data-testid="select-items-per-page"
            >
              <SelectValue placeholder="Items per page" />
            </SelectTrigger>
            <SelectContent className="border-slate-200/90 dark:border-white/10 dark:bg-zinc-950">
              <SelectItem value="10" className="dark:text-slate-100">10 per page</SelectItem>
              <SelectItem value="25" className="dark:text-slate-100">25 per page</SelectItem>
              <SelectItem value="50" className="dark:text-slate-100">50 per page</SelectItem>
            </SelectContent>
          </Select>
          {/* Phones show a card per test, without columns. */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                className="hidden border-slate-200/90 text-gray-900 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:hover:bg-white/10 md:inline-flex"
                data-testid="button-columns"
              >
                <SlidersHorizontal className="mr-2 h-4 w-4" />
                Columns
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="border-slate-200/90 bg-white dark:border-white/10 dark:bg-zinc-950">
              {OPTIONAL_COLUMNS.map(({ key, label }) => (
                <DropdownMenuCheckboxItem
                  key={key}
                  className="text-gray-900 dark:text-slate-200"
                  checked={isColumnShown(columns, key)}
                  onCheckedChange={(checked) => handleColumnChange({ [key]: checked === true })}
                  // Keep the menu open so several columns can be changed at once.
                  onSelect={(e) => e.preventDefault()}
                  data-testid={`column-${key}`}
                >
                  {label}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {loadFailed ? (
        <div
          className="rounded-xl border border-slate-200/90 bg-white px-4 py-10 text-center text-sm text-slate-600 shadow-sm dark:border-white/10 dark:bg-white/5 dark:text-slate-300"
          role="alert"
        >
          <p>Your tests could not be loaded. Check your connection and try again.</p>
          <Button variant="outline" size="sm" className="mt-4" onClick={() => void load()}>
            Try again
          </Button>
        </div>
      ) : tests.length === 0 ? (
        <div className="rounded-xl border border-slate-200/90 bg-white px-4 py-10 text-center shadow-sm dark:border-white/10 dark:bg-white/5">
          <p className="font-medium text-[color:var(--app-text)]">You haven&apos;t taken any tests yet</p>
          <p className="mt-1 text-sm text-[color:var(--app-muted)]">Your tests appear here as soon as you start one.</p>
          <Button size="sm" className="mt-4" onClick={() => router.push("/test-creation/study-create")}>
            Create a test
          </Button>
        </div>
      ) : (
        <TestTable
          tests={visibleTests}
          columns={columns}
          onResume={handleResume}
          onViewResults={handleViewResults}
          onViewAnalysis={handleViewAnalysis}
          onEditMode={(testId) => setOpenDialog({ kind: "mode", testId })}
          onDelete={(testId) => setOpenDialog({ kind: "delete", testId })}
        />
      )}

      {!loadFailed && tests.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground dark:text-slate-400" data-testid="text-tests-range">
            {filteredTests.length === 0
              ? `Showing 0 of ${tests.length} tests`
              : `Showing ${firstIndex + 1}–${firstIndex + visibleTests.length} of ${filteredTests.length} ${
                  filteredTests.length === 1 ? "test" : "tests"
                }`}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
              className="dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
              data-testid="button-previous"
            >
              Previous
            </Button>
            <span className="text-sm tabular-nums text-muted-foreground dark:text-slate-400">
              Page {page} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage(page + 1)}
              className="dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
              data-testid="button-next"
            >
              Next
            </Button>
          </div>
        </div>
      )}

      {dialogTest && openDialog.kind === "mode" && (
        <EditTestModeDialog
          test={dialogTest}
          onClose={closeDialog}
          onConfirm={(tutor) => handleSaveMode(dialogTest.id, tutor)}
        />
      )}
      {dialogTest && openDialog.kind === "delete" && (
        <DeleteTestDialog test={dialogTest} onClose={closeDialog} onConfirm={() => handleDelete(dialogTest.id)} />
      )}
    </div>
  );
}
