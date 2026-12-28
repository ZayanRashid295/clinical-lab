"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/router";
import { Button } from "@/shared/ui/button";
import { CheckCircle, XCircle, Circle, ChevronLeft, ChevronRight, Play, BarChart3 } from "lucide-react";
import { Skeleton } from "@/shared/ui/skeleton";
import { QuestionPapersService } from "@/app/services/assessments/question-papers.service";
import {
  getQuestionHierarchyColumns,
  type QuestionHierarchySlice,
} from "@/app/utils/question-hierarchy-display";
import { ApiHttpError } from "@/app/services/base/api-http-error";
import { isOpenHiddenTest, isTestFinished, needsTestPage, openTestUrl } from "@/app/utils/test-completion";
import { dateTime, formatTimeSpent, modeLabel } from "@/app/utils/test-labels";

interface QuestionPaperQuestion {
  id: string;
  questionId: string;
  order: number;
  userAnswer?: string;
  isCorrect?: boolean;
  timeSpent?: number;
  markedForReview: boolean;
  /** `question` is the start of the question as plain text. */
  question?: QuestionHierarchySlice & { id: string; question?: string };
}

interface AssessmentResults {
  questionPaper: {
    id: string;
    name: string;
    type: string;
    timeLimit?: number;
    completedAt?: string | null;
    createdAt?: string;
  };
  results: {
    totalQuestions: number;
    answeredQuestions: number;
    unansweredQuestions: number;
    correctAnswers: number;
    incorrectAnswers: number;
    score: number;
    percentage: number;
  };
  questions: QuestionPaperQuestion[];
}

export default function TestResultsPage() {
  const router = useRouter();
  const { id } = router.query;
  const [results, setResults] = useState<AssessmentResults | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<"missing" | "failed" | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [showFilter, setShowFilter] = useState("All");

  const questionPapersService = new QuestionPapersService();

  useEffect(() => {
    if (!id || typeof id !== "string") return;

    const fetchResults = async () => {
      try {
        setIsLoading(true);
        setError(null);
        const data = await questionPapersService.getAssessmentResults(id);
        if (isOpenHiddenTest(data.questionPaper)) {
          await router.replace(openTestUrl(id, data.questionPaper.type));
          return;
        }
        // Backend returns a compatible shape but TS types differ slightly, so cast for now
        setResults(data as any);
      } catch (err) {
        console.error("Failed to fetch results:", err);
        // 403: a test of another student. Anything else can work on a second try.
        setError(ApiHttpError.is(err) && [403, 404].includes(err.status) ? "missing" : "failed");
      } finally {
        setIsLoading(false);
      }
    };

    fetchResults();
  }, [id, attempt]);

  if (isLoading) {
    return (
      <div className="w-full">
        <div className="w-full space-y-6 px-4 py-5 sm:px-6 lg:px-8">
          <Skeleton className="h-8 w-64" />
          <div className="grid grid-cols-3 gap-4">
            <Skeleton className="h-32" />
            <Skeleton className="h-32" />
            <Skeleton className="h-32" />
          </div>
          <Skeleton className="h-96" />
        </div>
      </div>
    );
  }

  if (error || !results) {
    return (
      <div className="w-full">
        <div className="w-full px-4 py-5 sm:px-6 lg:px-8">
          <h1 className="text-2xl font-semibold tracking-tight text-[color:var(--app-text)]">
            {error === "missing" ? "Test not found" : "Your results could not be loaded"}
          </h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400" role="alert">
            {error === "missing"
              ? "It may have been deleted, or the link is wrong."
              : "Your answers are saved. Check your connection and try again."}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {error !== "missing" && <Button onClick={() => setAttempt((n) => n + 1)}>Try again</Button>}
            <Button
              variant={error === "missing" ? "default" : "outline"}
              onClick={() => router.push("/previous-tests")}
            >
              Back to Previous Tests
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const { questionPaper, results: stats, questions } = results;
  const totalCount = stats.totalQuestions || questions.length;
  const correctCount = stats.correctAnswers;
  const incorrectCount = stats.incorrectAnswers;
  const answeredCount = stats.answeredQuestions;
  const omittedCount = stats.unansweredQuestions ?? Math.max(0, totalCount - answeredCount);
  const markedCount = questions.filter((q) => q.markedForReview).length;
  const score = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;
  const accuracy = answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : null;
  const completion = totalCount > 0 ? Math.round((answeredCount / totalCount) * 100) : 0;
  const finished = isTestFinished({
    type: questionPaper.type,
    completedAt: questionPaper.completedAt,
    questionCount: totalCount,
    answeredCount,
  });

  const isEmpty = questions.length === 0;
  const isMock = questionPaper.type === "mock";
  const totalTime = questions.reduce((sum, q) => sum + (q.timeSpent ?? 0), 0);
  const facts = [
    questionPaper.createdAt && dateTime(questionPaper.createdAt),
    modeLabel(questionPaper.type, questionPaper.timeLimit),
    totalTime > 0 && `${formatTimeSpent(totalTime)} on questions`,
  ].filter(Boolean);

  const filteredQuestions = questions.filter((q) => {
    if (showFilter === "All") return true;
    if (showFilter === "Correct") return q.isCorrect === true;
    if (showFilter === "Incorrect") return q.isCorrect === false;
    if (showFilter === "Omitted") return !q.userAnswer;
    if (showFilter === "Marked") return q.markedForReview;
    return false;
  });

  const getStatusIcon = (q: QuestionPaperQuestion) => {
    if (q.isCorrect === true) return <CheckCircle className="h-5 w-5 text-green-600 dark:text-green-400" aria-label="Correct" />;
    if (q.isCorrect === false) return <XCircle className="h-5 w-5 text-red-600 dark:text-red-400" aria-label="Incorrect" />;
    return <Circle className="h-5 w-5 text-slate-300 dark:text-slate-600" aria-label="Not answered" />;
  };

  const openQuestion = (q: QuestionPaperQuestion) => {
    const qid = q.questionId || q.question?.id;
    router.push(qid ? `/test-session/${id}?question=${encodeURIComponent(qid)}` : `/test-session/${id}`);
  };

  const card =
    "rounded-xl border border-slate-200/90 bg-white shadow-sm dark:border-white/10 dark:bg-white/5 dark:backdrop-blur-md";
  const bar = (pct: number, tone: string) => (
    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
      <div className={`h-full rounded-full ${tone}`} style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
    </div>
  );
  const filters: { key: string; label: string; count: number }[] = [
    { key: "All", label: "All", count: questions.length },
    { key: "Correct", label: "Correct", count: correctCount },
    { key: "Incorrect", label: "Incorrect", count: incorrectCount },
    { key: "Omitted", label: "Not answered", count: omittedCount },
    { key: "Marked", label: "Marked", count: markedCount },
  ];

  return (
    <div className="w-full space-y-5 px-4 py-5 sm:px-6 lg:px-8" data-testid="page-test-results">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <button
            type="button"
            onClick={() => router.push(isMock ? "/mock-exams" : "/previous-tests")}
            className="mb-1 inline-flex items-center gap-1 text-sm text-slate-500 transition hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          >
            <ChevronLeft className="h-4 w-4" /> {isMock ? "Mock Exams" : "Previous Tests"}
          </button>
          <h1 className="text-2xl font-semibold tracking-tight text-[color:var(--app-text)]">
            {questionPaper.name}
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            {isEmpty
              ? "No questions were saved in this test"
              : !finished
              ? `In progress · ${answeredCount} of ${totalCount} answered`
              : omittedCount > 0
                ? `Test results · ${omittedCount} skipped, counted as wrong`
                : "Test results"}
          </p>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400" data-testid="text-test-facts">
            {facts.join(" · ")}
          </p>
        </div>
        {!isEmpty && (
        <div className="flex gap-2">
          {!finished && (
            <Button
              onClick={() =>
                router.push(
                  needsTestPage(questionPaper) ? openTestUrl(questionPaper.id, questionPaper.type) : `/test-session/${id}`
                )
              }
              className="bg-primary-600 text-white shadow-sm hover:bg-primary-700"
              data-testid="button-resume-test"
            >
              <Play className="mr-1.5 h-4 w-4" /> Resume test
            </Button>
          )}
          <Button
            variant="outline"
            onClick={() => router.push(`/test-analysis/${id}`)}
            className="border-slate-200/90 dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:hover:bg-white/10"
          >
            <BarChart3 className="mr-1.5 h-4 w-4" /> Analysis
          </Button>
        </div>
        )}
      </div>

      {isEmpty ? (
        <div className={`${card} px-4 py-10 text-center`}>
          <p className="font-medium text-[color:var(--app-text)]">This test has no questions</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            It was closed before its questions were saved. You can delete it from Previous Tests.
          </p>
          <Button size="sm" className="mt-4" onClick={() => router.push("/test-creation/study-create")}>
            Create a test
          </Button>
        </div>
      ) : (
      <>
      {/* Summary */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <div className={`${card} p-4 sm:p-5`}>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 sm:text-sm">Score</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            {score}
            <span className="text-base font-normal text-slate-400">%</span>
          </p>
          {bar(score, "bg-primary-600")}
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {correctCount} of {totalCount} correct
          </p>
        </div>
        <div className={`${card} p-4 sm:p-5`}>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 sm:text-sm">Accuracy</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            {accuracy === null ? "—" : accuracy}
            {accuracy !== null && <span className="text-base font-normal text-slate-400">%</span>}
          </p>
          {bar(accuracy ?? 0, "bg-green-600")}
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="hidden sm:inline">Of answered · </span>
            {correctCount} right, {incorrectCount} wrong
          </p>
        </div>
        <div className={`${card} p-4 sm:p-5`}>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 sm:text-sm">Completed</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            {answeredCount}
            <span className="text-base font-normal text-slate-400">/{totalCount}</span>
          </p>
          {bar(completion, "bg-slate-400 dark:bg-slate-500")}
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{completion}% answered</p>
        </div>
      </div>

      {/* Questions */}
      <section className={`${card} overflow-hidden`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-4 py-3 dark:border-white/10 sm:px-5">
          <h2 className="font-semibold text-slate-900 dark:text-white">Questions</h2>
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter questions">
            {filters.map((f) => (
              <button
                key={f.key}
                type="button"
                role="tab"
                aria-selected={showFilter === f.key}
                onClick={() => setShowFilter(f.key)}
                className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                  showFilter === f.key
                    ? "border-primary-600 bg-primary-600 text-white"
                    : "border-slate-200 text-slate-600 hover:border-slate-300 dark:border-white/10 dark:text-slate-300 dark:hover:border-white/20"
                }`}
              >
                {f.label} <span className="tabular-nums opacity-70">{f.count}</span>
              </button>
            ))}
          </div>
        </div>

        {filteredQuestions.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">No questions match this filter.</p>
        ) : (
          <>
            <div className="hidden grid-cols-[3.5rem_2rem_minmax(0,1fr)_minmax(0,12rem)_4.5rem_1.25rem] gap-3 border-b border-slate-100 px-5 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-white/5 dark:text-slate-400 md:grid">
              <span>#</span>
              <span />
              <span>Question</span>
              <span>Category</span>
              <span className="text-right">Time</span>
              <span />
            </div>
            <ul>
              {filteredQuestions.map((q) => {
                const cols = getQuestionHierarchyColumns(q.question);
                const number = questions.indexOf(q) + 1;
                const topic = [cols.topic, cols.system].filter((name) => name !== "—").join(" · ");
                const text = q.question?.question || topic || "Question";
                return (
                  <li key={q.id} className="border-b border-slate-100 last:border-0 dark:border-white/5">
                    <button
                      type="button"
                      onClick={() => openQuestion(q)}
                      className="group grid w-full grid-cols-[2.5rem_1.5rem_minmax(0,1fr)_1.25rem] items-center gap-3 px-4 py-3 text-left transition hover:bg-slate-50 dark:hover:bg-white/5 md:grid-cols-[3.5rem_2rem_minmax(0,1fr)_minmax(0,12rem)_4.5rem_1.25rem] md:px-5"
                      data-testid={`row-question-${number}`}
                      title={finished || q.userAnswer ? "Review this question" : "Answer this question"}
                    >
                      <span className="text-sm font-semibold tabular-nums text-slate-900 dark:text-white">Q{number}</span>
                      <span>{getStatusIcon(q)}</span>
                      <span className="min-w-0">
                        <span
                          className="line-clamp-2 text-sm font-medium text-slate-900 dark:text-white md:line-clamp-1"
                          title={text}
                        >
                          {text}
                        </span>
                        <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400 md:truncate" title={topic}>
                          {topic}
                          {(q.timeSpent ?? 0) > 0 && (
                            <span className="md:hidden"> · {formatTimeSpent(q.timeSpent)}</span>
                          )}
                          {q.markedForReview && <span className="text-amber-600 dark:text-amber-400"> · Marked</span>}
                        </span>
                      </span>
                      <span className="hidden truncate text-sm text-slate-600 dark:text-slate-300 md:block" title={cols.category}>
                        {cols.category}
                      </span>
                      <span className="hidden text-right text-sm tabular-nums text-slate-500 dark:text-slate-400 md:block">
                        {formatTimeSpent(q.timeSpent)}
                      </span>
                      <ChevronRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-primary-600 dark:text-slate-600" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
      </>
      )}
    </div>
  );
}
