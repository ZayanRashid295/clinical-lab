"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { TestTable } from "./TestTable";
import { openTestUrl } from "@/app/utils/test-completion";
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
import { QuestionPaperQuestionsService } from "@/app/services/assessments/question-paper-questions.service";
import { authService } from "@/shared/services/auth.service";
import { getQuestionHierarchyColumns } from "@/app/utils/question-hierarchy-display";
import { APP_PAGE_PADDING, APP_PAGE_SHELL } from "@/app/config/app-shell";
import { mapWithLimit } from "@/app/utils/map-with-limit";
import { cn } from "@/shared/utils/cn";

interface TestData {
  id: string;
  score: number;
  name: string;
  date: string;
  mode: string;
  pool: string;
  subjects: string;
  systems: string;
  questionCount: number;
  answeredCount: number;
  type?: string;
  timeLimit?: number | null;
  completedAt?: string | null;
}

const questionPapersService = new QuestionPapersService();
const questionsService = new QuestionPaperQuestionsService();

function modeLabel(type?: string, timeLimit?: number | null): string {
  if (type === "mock") return "Mock exam";
  if (type === "exam") return timeLimit ? "Timed" : "Untimed";
  return type === "timed" ? "Tutored, Timed" : "Tutored, Untimed";
}

/** Score, progress and subjects of one test, worked out from its questions. */
async function loadTestDetails(paper: any): Promise<TestData> {
  // Get questions for this paper (with pagination if needed)
  // We need to fetch questions to calculate score and extract subjects/systems
  let allQuestions: any[] = [];
  let page = 1;
  let hasMore = true;
  const totalQuestionCount = paper._count?.questionPaperQuestions || paper.totalQuestions || 0;
  
  // Only fetch if we have questions
  if (totalQuestionCount > 0) {
    while (hasMore) {
      const questionsResponse = await questionsService.getQuestionPaperQuestions({
        questionPaperId: paper.id,
        page,
        // Tests hold at most 40 questions: one request instead of several 10-item pages.
        limit: 100,
      });

      // Handle both array and paginated response formats
      const questionsArray = Array.isArray(questionsResponse)
        ? questionsResponse
        : (questionsResponse as any)?.data || [];
      
      allQuestions = [...allQuestions, ...questionsArray];
      
      // Check if there are more pages
      if (Array.isArray(questionsResponse)) {
        hasMore = false; // If it's an array, we got everything
      } else {
        const pagination = (questionsResponse as any)?.pagination;
        hasMore = pagination && page < pagination.totalPages;
        page++;
      }
    }
  }
  
  const questionsArray = allQuestions;

  // Calculate score
  const totalQuestions = totalQuestionCount || questionsArray.length;
  const correctAnswers = questionsArray.filter((q) => q.isCorrect === true).length;
  const answeredCount = questionsArray.filter(
    (q) => q.userAnswer !== null && q.userAnswer !== undefined && q.userAnswer !== ""
  ).length;
  const score = totalQuestions > 0 ? Math.round((correctAnswers / totalQuestions) * 100) : 0;

  // Extract unique subjects and systems from questions
  const subjectsSet = new Set<string>();
  const systemsSet = new Set<string>();

  questionsArray.forEach((qpq) => {
    const h = getQuestionHierarchyColumns(qpq.question);
    if (h.subject !== "—") subjectsSet.add(h.subject);
    if (h.system !== "—") systemsSet.add(h.system);
  });

  // The pool chosen on Create Test is not saved with the test.
  const pool = "Custom";

  return {
    id: paper.id,
    score,
    name: paper.name,
    date: new Date(paper.createdAt).toLocaleDateString(),
    mode: modeLabel(paper.type, paper.timeLimit),
    pool,
    subjects: Array.from(subjectsSet).join(", ") || "Multiple",
    systems: Array.from(systemsSet).join(", ") || "Multiple",
    questionCount: totalQuestions,
    answeredCount,
    type: paper.type,
    timeLimit: paper.timeLimit,
    completedAt: paper.completedAt,
  };
}

export default function PreviousTestsPage() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [papers, setPapers] = useState<any[]>([]);
  const [details, setDetails] = useState<Record<string, TestData>>({});
  const [pageSize, setPageSize] = useState(10);
  const [requestedPage, setPage] = useState(1);
  const [columns, setColumns] = useState<ColumnChoice>({});
  const [openDialog, setOpenDialog] = useState<{ kind: "mode" | "delete"; testId: string } | null>(null);

  useEffect(() => setColumns(loadColumnChoice()), []);

  useEffect(() => {
    const fetchPapers = async () => {
      try {
        const user = authService.getCurrentUser();
        if (!user?.id) {
          setLoadFailed(true);
          return;
        }
        setPapers(await questionPapersService.getAllQuestionPapers({ userId: user.id, status: "ACTIVE" }));
      } catch (error) {
        console.error("Failed to fetch tests:", error);
        setLoadFailed(true);
      } finally {
        setIsLoading(false);
      }
    };

    fetchPapers();
  }, []);

  const filteredPapers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return papers.filter((paper) => (paper.name ?? "").toLowerCase().includes(query));
  }, [papers, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredPapers.length / pageSize));
  // Deleting the only test on the last page leaves that page empty.
  const page = Math.min(requestedPage, totalPages);
  const firstIndex = (page - 1) * pageSize;
  const visiblePapers = useMemo(
    () => filteredPapers.slice(firstIndex, firstIndex + pageSize),
    [filteredPapers, firstIndex, pageSize]
  );

  // Questions are only needed for the tests on screen; loaded ones are kept.
  useEffect(() => {
    const missing = visiblePapers.filter((paper) => !details[paper.id]);
    if (missing.length === 0 || loadFailed) return;
    let cancelled = false;
    // Short wait so typing in the search box doesn't start a load per letter.
    const timer = setTimeout(async () => {
      try {
        const loaded = await mapWithLimit(missing, 6, loadTestDetails);
        if (cancelled) return;
        setDetails((prev) => ({ ...prev, ...Object.fromEntries(loaded.map((t) => [t.id, t])) }));
      } catch (error) {
        console.error("Failed to fetch test details:", error);
        if (!cancelled) setLoadFailed(true);
      }
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [visiblePapers, details, loadFailed]);

  const visibleTests = visiblePapers.map((paper) => details[paper.id]).filter(Boolean);
  // Rows that are already loaded stay on screen while another one moves up after a delete.
  const detailsReady = visibleTests.length > 0 || visiblePapers.length === 0;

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
    const url = openTestUrl(id, papers.find((paper) => paper.id === id)?.type);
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
    const change = { type, timeLimit: null };
    setPapers((prev) => prev.map((paper) => (paper.id === id ? { ...paper, ...change } : paper)));
    setDetails((prev) => ({ ...prev, [id]: { ...prev[id], ...change, mode: modeLabel(type) } }));
  };

  const handleDelete = async (id: string) => {
    await questionPapersService.delete(id);
    setPapers((prev) => prev.filter((paper) => paper.id !== id));
  };

  const dialogTest = openDialog && details[openDialog.testId];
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
            placeholder="Search tests..."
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
          <Button variant="outline" size="sm" className="mt-4" onClick={() => window.location.reload()}>
            Try again
          </Button>
        </div>
      ) : detailsReady ? (
        <TestTable
          tests={visibleTests}
          columns={columns}
          onResume={handleResume}
          onViewResults={handleViewResults}
          onViewAnalysis={handleViewAnalysis}
          onEditMode={(testId) => setOpenDialog({ kind: "mode", testId })}
          onDelete={(testId) => setOpenDialog({ kind: "delete", testId })}
        />
      ) : (
        <Skeleton className="h-64 w-full bg-muted dark:bg-white/10" />
      )}

      {!loadFailed && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground dark:text-slate-400" data-testid="text-tests-range">
            {filteredPapers.length === 0
              ? `Showing 0 of ${papers.length} tests`
              : `Showing ${firstIndex + 1}–${firstIndex + visiblePapers.length} of ${filteredPapers.length} tests`}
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
