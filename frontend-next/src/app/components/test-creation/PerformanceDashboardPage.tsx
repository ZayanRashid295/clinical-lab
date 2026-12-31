"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/router";
import { AlertCircle, BarChart3, CheckCircle2, ChevronRight, ClipboardList, Plus } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Skeleton } from "@/shared/ui/skeleton";
import { QuestionPapersService, type TopicPerformance } from "@/app/services/assessments/question-papers.service";
import { authService } from "@/shared/services/auth.service";
import { isTestFinished } from "@/app/utils/test-completion";
import { MIN_ANSWERED_TO_JUDGE, scoreBar, scoreTone, STRONG_FROM, WEAK_BELOW } from "@/app/utils/score-level";
import { modeLabel } from "@/app/utils/test-labels";
import { cn } from "@/shared/utils/cn";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";

interface TestSummary {
  id: string;
  name: string;
  /** Percent of all questions, skipped ones included. */
  score: number;
  correctCount: number;
  questionCount: number;
  answeredCount: number;
  type?: string;
  timeLimit?: number | null;
  completedAt?: string | null;
  /** When it was finished; older tests only know when they were started. */
  date: Date;
}

interface TopicScore extends TopicPerformance {
  score: number;
}

/** A shorter test says little, so it can't be the best one. */
const MIN_QUESTIONS_FOR_BEST = 5;
const CHART_TESTS = 10;
const RECENT_TESTS = 5;
const TOPICS_SHOWN = 5;

const questionPapersService = new QuestionPapersService();

const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
const plural = (count: number, word: string) => `${count.toLocaleString()} ${word}${count === 1 ? "" : "s"}`;
const shortDate = (date: Date) => date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
const fullDate = (date: Date) => date.toLocaleDateString(undefined, { dateStyle: "medium" });

const shell = "w-full space-y-5 px-4 py-5 sm:px-6 lg:px-8";
const card =
  "rounded-xl border border-slate-200/90 bg-white shadow-sm dark:border-white/10 dark:bg-white/5 dark:backdrop-blur-md";
const outlineButton =
  "border-slate-200/90 dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:hover:bg-white/10";

function StatCard({ label, value, note, score }: { label: string; value: string; note: string; score?: number | null }) {
  return (
    <div className={`${card} p-4 sm:p-5`} data-testid={`card-stat-${label.toLowerCase().replace(/\s+/g, "-")}`}>
      <p className="text-xs font-medium text-slate-500 dark:text-slate-400 sm:text-sm">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight text-slate-900 dark:text-white sm:text-3xl">
        {value}
      </p>
      {score !== undefined && (
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
          <div className={cn("h-full rounded-full", scoreBar(score))} style={{ width: `${score ?? 0}%` }} />
        </div>
      )}
      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{note}</p>
    </div>
  );
}

function TopicList({
  title,
  icon,
  topics,
  empty,
}: {
  title: string;
  icon: React.ReactNode;
  topics: TopicScore[];
  empty: string;
}) {
  return (
    <section className={`${card} p-4 sm:p-5`}>
      <h2 className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
        {icon} {title}
      </h2>
      {topics.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{empty}</p>
      ) : (
        <ul className="mt-2 divide-y divide-slate-100 dark:divide-white/5">
          {topics.map((t) => (
            <li key={`${t.system}|${t.topic}`} className="flex items-center justify-between gap-4 py-2.5">
              <span className="min-w-0">
                <span className="block text-sm font-medium text-slate-900 dark:text-white">{t.topic}</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  {t.system && `${t.system} · `}
                  {t.correct} of {t.answered} right
                </span>
              </span>
              <span className={cn("flex-none text-sm font-semibold tabular-nums", scoreTone(t.score))}>{t.score}%</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function PerformanceDashboardPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  /** Finished tests only: blank questions would count as wrong answers. */
  const [tests, setTests] = useState<TestSummary[]>([]);
  const [unfinishedCount, setUnfinishedCount] = useState(0);
  /** null when they could not be loaded; the scores are shown all the same. */
  const [topics, setTopics] = useState<TopicPerformance[] | null>([]);
  const [showAll, setShowAll] = useState(false);

  /** `quiet` keeps what is on the page while loading, and when it fails. */
  const load = useCallback(async (quiet = false) => {
    if (!quiet) {
      setLoading(true);
      setFailed(false);
    }
    try {
      const user = authService.getCurrentUser();
      if (!user?.id) return;

      // The list also scores tests whose time ran out, so the topics come after it.
      const papers = await questionPapersService.getAllQuestionPapers({ userId: user.id, status: "ACTIVE" });
      const topicRows = await questionPapersService.getTopicPerformance().catch((err) => {
        console.error("Failed to load the topics:", err);
        return null;
      });

      if (quiet && !topicRows) return;

      const summaries = papers
        .map((paper): TestSummary => {
          const questionCount = paper._count?.questionPaperQuestions ?? paper.totalQuestions ?? 0;
          // Not sent for an open exam, which is left out below.
          const correctCount = paper.correctCount ?? 0;
          return {
            id: paper.id,
            name: paper.name || "Untitled test",
            score: percent(correctCount, questionCount),
            correctCount,
            questionCount,
            answeredCount: paper.answeredCount ?? 0,
            type: paper.type,
            timeLimit: paper.timeLimit,
            completedAt: paper.completedAt,
            date: new Date(paper.completedAt ?? paper.createdAt),
          };
        })
        // A test closed before its questions were saved can never be finished.
        .filter((t) => t.questionCount > 0)
        .sort((a, b) => b.date.getTime() - a.date.getTime());
      // Same rule as the "In progress" label on Previous Tests.
      const finished = summaries.filter(isTestFinished);
      setTests(finished);
      setUnfinishedCount(summaries.length - finished.length);
      setTopics(topicRows);
      setFailed(false);
    } catch (err) {
      console.error("Failed to load the tests:", err);
      if (!quiet) setFailed(true);
    } finally {
      if (!quiet) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useAutoRefresh(() => load(true), { every: 60_000 });

  const totals = useMemo(() => {
    const questions = tests.reduce((sum, t) => sum + t.questionCount, 0);
    const correct = tests.reduce((sum, t) => sum + t.correctCount, 0);
    const best = tests
      .filter((t) => t.questionCount >= MIN_QUESTIONS_FOR_BEST)
      .reduce<TestSummary | null>((top, t) => (!top || t.score > top.score ? t : top), null);
    return { questions, correct, score: percent(correct, questions), best };
  }, [tests]);

  const { weak, strong } = useMemo(() => {
    const judged = (topics ?? [])
      .filter((t) => t.answered >= MIN_ANSWERED_TO_JUDGE)
      .map((t) => ({ ...t, score: percent(t.correct, t.answered) }));
    return {
      weak: judged
        .filter((t) => t.score < WEAK_BELOW)
        .sort((a, b) => a.score - b.score || b.answered - a.answered)
        .slice(0, TOPICS_SHOWN),
      strong: judged
        .filter((t) => t.score >= STRONG_FROM)
        .sort((a, b) => b.score - a.score || b.answered - a.answered)
        .slice(0, TOPICS_SHOWN),
    };
  }, [topics]);

  const header = (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-[color:var(--app-text)]">Performance</h1>
        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
          Your scores over all finished tests, and what to study next.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" className={outlineButton} onClick={() => router.push("/previous-tests")}>
          <ClipboardList className="mr-1.5 h-4 w-4" /> Previous Tests
        </Button>
        <Button
          className="bg-primary-600 text-white shadow-sm hover:bg-primary-700"
          onClick={() => router.push("/test-creation/study-create")}
        >
          <Plus className="mr-1.5 h-4 w-4" /> Create a test
        </Button>
      </div>
    </div>
  );

  if (loading) {
    return (
      <div className={shell} data-testid="page-performance-loading">
        {header}
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-32 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (failed) {
    return (
      <div className={shell} data-testid="page-performance">
        {header}
        <div className={`${card} px-4 py-10 text-center`} role="alert">
          <p className="font-medium text-[color:var(--app-text)]">Your tests could not be loaded</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Your answers are saved. Check your connection and try again.
          </p>
          <Button size="sm" className="mt-4" onClick={() => void load()}>
            Try again
          </Button>
        </div>
      </div>
    );
  }

  if (tests.length === 0) {
    return (
      <div className={shell} data-testid="page-performance">
        {header}
        <div className={`${card} px-4 py-10 text-center`}>
          <p className="font-medium text-[color:var(--app-text)]">
            {unfinishedCount > 0 ? "No finished tests yet" : "No tests yet"}
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {unfinishedCount > 0
              ? "Finish a test and its score will show here. You can resume your tests from Previous Tests."
              : "Finish your first test and its score will show here."}
          </p>
        </div>
      </div>
    );
  }

  const latest = tests[0];
  const chartTests = tests.slice(0, CHART_TESTS).reverse();
  const listed = showAll ? tests : tests.slice(0, RECENT_TESTS);

  return (
    <div className={shell} data-testid="page-performance">
      {header}

      {unfinishedCount > 0 && (
        <p className="text-sm text-slate-500 dark:text-slate-400" data-testid="text-unfinished-note">
          {plural(unfinishedCount, "unfinished test")} not counted here.{" "}
          <button
            type="button"
            className="font-medium text-primary-700 underline-offset-2 hover:underline dark:text-primary-300"
            onClick={() => router.push("/previous-tests")}
          >
            {unfinishedCount === 1 ? "Resume it" : "Resume them"}
          </button>
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard
          label="Overall score"
          value={`${totals.score}%`}
          score={totals.score}
          note={`${totals.correct.toLocaleString()} of ${plural(totals.questions, "question")} right`}
        />
        <StatCard
          label="Latest test"
          value={`${latest.score}%`}
          score={latest.score}
          note={`${latest.correctCount} of ${latest.questionCount} right · ${shortDate(latest.date)}`}
        />
        <StatCard
          label="Best test"
          value={totals.best ? `${totals.best.score}%` : "-"}
          score={totals.best?.score ?? null}
          note={
            totals.best
              ? `${totals.best.correctCount} of ${totals.best.questionCount} right · ${shortDate(totals.best.date)}`
              : `From tests with ${MIN_QUESTIONS_FOR_BEST} or more questions`
          }
        />
        <StatCard
          label="Finished tests"
          value={tests.length.toLocaleString()}
          note={`${plural(totals.questions, "question")} in total`}
        />
      </div>

      {topics === null ? (
        <section className={`${card} flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5`} role="alert">
          <p className="text-sm text-slate-600 dark:text-slate-300">Your topics could not be loaded.</p>
          <Button size="sm" variant="outline" className={outlineButton} onClick={() => void load()}>
            Try again
          </Button>
        </section>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <TopicList
            title="Study next"
            icon={<AlertCircle className="h-4 w-4 text-amber-500" />}
            topics={weak}
            empty={`No weak topics so far. A topic shows here below ${WEAK_BELOW}%, once you have answered ${MIN_ANSWERED_TO_JUDGE} of its questions.`}
          />
          <TopicList
            title="Strong topics"
            icon={<CheckCircle2 className="h-4 w-4 text-green-600" />}
            topics={strong}
            empty={`None yet. A topic shows here from ${STRONG_FROM}%, once you have answered ${MIN_ANSWERED_TO_JUDGE} of its questions.`}
          />
        </div>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section className={`${card} p-4 sm:p-5`}>
          <h2 className="font-semibold text-slate-900 dark:text-white">Scores over time</h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {chartTests.length === 1
              ? "Your only finished test so far"
              : `Your last ${chartTests.length} finished tests, oldest first`}
            . Select a bar to open its results.
          </p>
          <div className="mt-4 flex justify-start gap-1 sm:gap-2">
            {chartTests.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => router.push(`/test-results/${t.id}`)}
                title={`${t.name}: ${t.score}%`}
                aria-label={`${t.name}, ${fullDate(t.date)}: ${t.score}%. Open results`}
                className="group flex min-w-0 max-w-[4rem] flex-1 flex-col items-center rounded-md p-0.5 transition hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600 dark:hover:bg-white/5"
              >
                <span className="flex h-44 w-full flex-col items-center justify-end">
                  <span className={cn("mb-1 text-[11px] font-semibold tabular-nums", scoreTone(t.score))}>{t.score}%</span>
                  {/* A thin bar for 0%, so it doesn't look like a missing test. */}
                  <span
                    className={cn("block w-full max-w-[2.5rem] rounded-t-md", scoreBar(t.score))}
                    style={{ height: `${Math.max(t.score * 0.85, 2)}%` }}
                  />
                </span>
                <span className="w-full border-t border-slate-200 pt-1.5 text-center text-[10px] leading-tight text-slate-500 dark:border-white/10 dark:text-slate-400">
                  {shortDate(t.date)}
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className={`${card} overflow-hidden`}>
          <h2 className="border-b border-slate-200/80 px-4 py-3 font-semibold text-slate-900 dark:border-white/10 dark:text-white sm:px-5">
            Finished tests
          </h2>
          <ul>
            {listed.map((t) => (
              <li
                key={t.id}
                className="flex items-center gap-2 border-b border-slate-100 pr-3 last:border-0 dark:border-white/5 sm:pr-4"
              >
                <button
                  type="button"
                  onClick={() => router.push(`/test-results/${t.id}`)}
                  title="Open results"
                  data-testid={`row-test-${t.id}`}
                  className="group flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left transition hover:bg-slate-50 dark:hover:bg-white/5 sm:px-5"
                >
                  <span className={cn("w-11 flex-none text-sm font-semibold tabular-nums", scoreTone(t.score))}>
                    {t.score}%
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-slate-900 dark:text-white">{t.name}</span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                      {t.completedAt ? "Finished" : "Started"} {fullDate(t.date)} · {plural(t.questionCount, "question")} ·{" "}
                      {modeLabel(t.type, t.timeLimit)}
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 flex-none text-slate-300 transition group-hover:text-primary-600 dark:text-slate-600" />
                </button>
                <Button
                  size="sm"
                  variant="outline"
                  className={cn("flex-none px-2.5", outlineButton)}
                  onClick={() => router.push(`/test-analysis/${t.id}`)}
                  aria-label={`Analysis of ${t.name}`}
                >
                  <BarChart3 className="h-4 w-4 sm:mr-1.5" />
                  <span className="hidden sm:inline">Analysis</span>
                </Button>
              </li>
            ))}
          </ul>
          {tests.length > RECENT_TESTS && (
            <div className="border-t border-slate-200/80 px-4 py-2 text-center dark:border-white/10">
              <Button size="sm" variant="ghost" onClick={() => setShowAll((all) => !all)}>
                {showAll ? "Show fewer" : `Show all ${tests.length}`}
              </Button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
