"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/router";
import { isOpenHiddenTest, isTestFinished, needsTestPage, openTestUrl } from "@/app/utils/test-completion";
import { Button } from "@/shared/ui/button";
import { Skeleton } from "@/shared/ui/skeleton";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  BookOpen,
  Activity,
  Lightbulb,
  Play,
  FileText,
} from "lucide-react";
import { QuestionPapersService } from "@/app/services/assessments/question-papers.service";
import {
  EmptyTestNotice,
  TestLoadError,
  testLoadFailure,
  type TestLoadFailure,
} from "@/app/components/test-results/TestPageStates";
import { getQuestionHierarchyColumns } from "@/app/utils/question-hierarchy-display";
import { formatTimeSpent, testFacts } from "@/app/utils/test-labels";

type AssessmentResults = Awaited<ReturnType<QuestionPapersService["getAssessmentResults"]>>;
type TestQuestion = AssessmentResults["questions"][number];

interface PerformanceStats {
  totalQuestions: number;
  answeredQuestions: number;
  correctAnswers: number;
  incorrectAnswers: number;
  unansweredQuestions: number;
  /** correct / total */
  score: number;
  /** correct / answered; null when nothing is answered */
  accuracy: number | null;
  averageTimePerQuestion: number;
  totalTimeSpent: number;
}

interface AreaStats {
  name: string;
  /** The system a topic belongs to. */
  system?: string;
  total: number;
  answered: number;
  correct: number;
  incorrect: number;
  unanswered: number;
  /** correct / answered; null when nothing in this area is answered */
  accuracy: number | null;
  averageTime: number;
}

/** Fewer answered questions than this and we don't judge an area or the test. */
const MIN_ANSWERED_TO_JUDGE = 3;
/** From here an area or the test counts as strong; below the second one it needs work. */
const STRONG_FROM = 80;
const WEAK_BELOW = 60;

const questionPapersService = new QuestionPapersService();

function areaStats(questions: TestQuestion[], kind: "topic" | "system"): AreaStats[] {
  const areas = new Map<string, { name: string; system?: string; rows: TestQuestion[] }>();
  for (const q of questions) {
    const names = getQuestionHierarchyColumns(q.question);
    const name = names[kind] !== "—" ? names[kind] : "Unknown";
    const system = kind === "topic" && names.system !== "—" ? names.system : undefined;
    const key = `${system ?? ""}|${name}`;
    const area = areas.get(key) ?? { name, system, rows: [] };
    area.rows.push(q);
    areas.set(key, area);
  }
  return [...areas.values()]
    .map(({ name, system, rows }) => {
      const s = summarize(rows);
      return {
        name,
        system,
        total: s.totalQuestions,
        answered: s.answeredQuestions,
        correct: s.correctAnswers,
        incorrect: s.incorrectAnswers,
        unanswered: s.unansweredQuestions,
        accuracy: s.accuracy,
        averageTime: s.averageTimePerQuestion,
      };
    })
    .sort((x, y) => y.total - x.total);
}

function summarize(questions: TestQuestion[]): PerformanceStats {
  const totalQuestions = questions.length;
  const correctAnswers = questions.filter((q) => q.isCorrect === true).length;
  const incorrectAnswers = questions.filter((q) => q.isCorrect === false).length;
  const answeredQuestions = correctAnswers + incorrectAnswers;
  const times = questions.map((q) => q.timeSpent ?? 0).filter((t) => t > 0);
  const totalTimeSpent = times.reduce((sum, t) => sum + t, 0);
  return {
    totalQuestions,
    answeredQuestions,
    correctAnswers,
    incorrectAnswers,
    unansweredQuestions: totalQuestions - answeredQuestions,
    score: totalQuestions > 0 ? Math.round((correctAnswers / totalQuestions) * 100) : 0,
    accuracy: answeredQuestions > 0 ? Math.round((correctAnswers / answeredQuestions) * 100) : null,
    averageTimePerQuestion: times.length > 0 ? Math.round(totalTimeSpent / times.length) : 0,
    totalTimeSpent,
  };
}

/** Topics that pass `test`, and systems that do when none of their own topics is listed already. */
function pickAreas(topics: AreaStats[], systems: AreaStats[], test: (accuracy: number) => boolean): AreaStats[] {
  const passes = (a: AreaStats) =>
    a.name !== "Unknown" && a.answered >= MIN_ANSWERED_TO_JUDGE && a.accuracy !== null && test(a.accuracy);
  const picked = topics.filter(passes);
  return [...picked, ...systems.filter((s) => passes(s) && !picked.some((t) => t.system === s.name))];
}

function recommend(stats: PerformanceStats, weak: AreaStats[], ended: boolean): string[] {
  const { totalQuestions, answeredQuestions, unansweredQuestions, accuracy, averageTimePerQuestion } = stats;
  const recs: string[] = [];
  if (unansweredQuestions > 0) {
    recs.push(
      ended
        ? `You skipped ${unansweredQuestions} question${unansweredQuestions === 1 ? "" : "s"}. Skipped questions count as wrong, so try to answer every one`
        : answeredQuestions === 0
          ? `Start the test: all ${totalQuestions} questions are still unanswered`
          : `Finish the remaining ${unansweredQuestions} question${unansweredQuestions === 1 ? "" : "s"} to get a full picture`
    );
  }
  if (answeredQuestions >= MIN_ANSWERED_TO_JUDGE && accuracy !== null) {
    if (accuracy < WEAK_BELOW) recs.push("Review the explanations for the questions you got wrong before moving on");
    if (weak.length > 0) recs.push(`Spend more time on ${weak.slice(0, 2).map((a) => a.name).join(" and ")}`);
    if (accuracy >= STRONG_FROM) recs.push("Strong accuracy so far. Keep practising to hold this level");
  }
  if (averageTimePerQuestion > 120) {
    recs.push("Work on pace: you're averaging over 2 minutes per question");
  }
  if (recs.length === 0) recs.push("Keep practising regularly to build on these results");
  return recs;
}

export default function TestAnalysisPage() {
  const router = useRouter();
  const { id } = router.query;
  const [isLoading, setIsLoading] = useState(true);
  const [failure, setFailure] = useState<TestLoadFailure | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState<AssessmentResults | null>(null);
  const [tab, setTab] = useState<"topics" | "systems" | "insights">("topics");

  useEffect(() => {
    if (!id || typeof id !== "string") return;

    const fetchData = async () => {
      try {
        setIsLoading(true);
        setFailure(null);
        const loaded = await questionPapersService.getAssessmentResults(id);
        if (isOpenHiddenTest(loaded.questionPaper)) {
          await router.replace(openTestUrl(id, loaded.questionPaper.type));
          return;
        }
        setData(loaded);
      } catch (error) {
        console.error("Failed to load the test analysis:", error);
        setFailure(testLoadFailure(error));
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, [id, attempt]);

  const analysis = useMemo(() => {
    if (!data) return null;
    const stats = summarize(data.questions);
    const topics = areaStats(data.questions, "topic");
    const systems = areaStats(data.questions, "system");
    const weak = pickAreas(topics, systems, (a) => a < WEAK_BELOW);
    const strong = pickAreas(topics, systems, (a) => a >= STRONG_FROM);
    return { stats, topics, systems, weak, strong, tips: recommend(stats, weak, Boolean(data.questionPaper.completedAt)) };
  }, [data]);

  const shell = "w-full space-y-5 px-4 py-5 sm:px-6 lg:px-8";
  const card =
    "rounded-xl border border-slate-200/90 bg-white shadow-sm dark:border-white/10 dark:bg-white/5 dark:backdrop-blur-md";

  if (isLoading) {
    return (
      <div className={shell}>
        <Skeleton className="h-8 w-64" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-72" />
      </div>
    );
  }

  if (failure || !data || !analysis) {
    return (
      <TestLoadError
        failure={failure ?? "failed"}
        title="Your analysis could not be loaded"
        onRetry={() => setAttempt((n) => n + 1)}
      />
    );
  }

  const { questionPaper, questions } = data;
  const ps = analysis.stats;
  const isEmpty = questions.length === 0;
  const isMock = questionPaper.type === "mock";
  const finished = isTestFinished({
    type: questionPaper.type,
    completedAt: questionPaper.completedAt,
    questionCount: ps.totalQuestions,
    answeredCount: ps.answeredQuestions,
  });
  const canJudge = ps.answeredQuestions >= MIN_ANSWERED_TO_JUDGE && ps.accuracy !== null;
  const mastery = !canJudge
    ? null
    : (ps.accuracy as number) >= STRONG_FROM
      ? { label: "Advanced", tone: "text-green-700 dark:text-green-300", bar: "bg-green-600" }
      : (ps.accuracy as number) >= WEAK_BELOW
        ? { label: "Intermediate", tone: "text-amber-700 dark:text-amber-300", bar: "bg-amber-500" }
        : { label: "Building", tone: "text-red-700 dark:text-red-300", bar: "bg-red-500" };
  const hasTime = ps.totalTimeSpent > 0;

  const bar = (pct: number, tone: string) => (
    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
      <div className={`h-full rounded-full ${tone}`} style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
    </div>
  );
  const accTone = (a: number | null) =>
    a === null
      ? "text-slate-400"
      : a >= STRONG_FROM
        ? "text-green-700 dark:text-green-300"
        : a >= WEAK_BELOW
          ? "text-amber-700 dark:text-amber-300"
          : "text-red-700 dark:text-red-300";
  const accBar = (a: number | null) =>
    a === null ? "bg-slate-300" : a >= STRONG_FROM ? "bg-green-600" : a >= WEAK_BELOW ? "bg-amber-500" : "bg-red-500";

  const AreaList = ({ rows, label }: { rows: AreaStats[]; label: string }) => (
    <section className={`${card} overflow-hidden`}>
      <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 px-4 py-3 dark:border-white/10 sm:px-5">
        <h2 className="font-semibold text-slate-900 dark:text-white">{label} performance</h2>
        <span className="hidden text-xs text-slate-500 dark:text-slate-400 sm:inline">Accuracy is out of the questions you answered</span>
      </div>
      <div className="hidden grid-cols-[minmax(0,1fr)_5rem_7rem_minmax(0,11rem)_4.5rem] gap-4 border-b border-slate-100 px-5 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-white/5 dark:text-slate-400 md:grid">
        <span>{label}</span>
        <span className="text-right">Answered</span>
        <span className="text-right">Right / wrong</span>
        <span>Accuracy</span>
        <span className="text-right">Avg time</span>
      </div>
      <ul>
        {rows.map((s) => (
          <li
            key={`${s.system ?? ""}|${s.name}`}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 border-b border-slate-100 px-4 py-3 last:border-0 dark:border-white/5 md:grid-cols-[minmax(0,1fr)_5rem_7rem_minmax(0,11rem)_4.5rem] md:px-5"
          >
            <span className="min-w-0">
              <span className="block text-sm font-medium text-slate-900 dark:text-white md:truncate" title={s.name}>
                {s.name}
              </span>
              <span className="block text-xs text-slate-500 dark:text-slate-400 md:hidden">
                {s.answered}/{s.total} answered · {s.correct} right, {s.incorrect} wrong
                {s.averageTime > 0 && ` · ${formatTimeSpent(s.averageTime)} each`}
              </span>
            </span>
            <span className="hidden text-right text-sm tabular-nums text-slate-700 dark:text-slate-300 md:block">
              {s.answered}/{s.total}
            </span>
            <span className="hidden text-right text-sm tabular-nums md:block">
              <span className="text-green-700 dark:text-green-400">{s.correct}</span>
              <span className="text-slate-400"> / </span>
              <span className="text-red-700 dark:text-red-400">{s.incorrect}</span>
            </span>
            <span className="flex items-center gap-2">
              <span className={`w-10 text-right text-sm font-semibold tabular-nums md:text-left ${accTone(s.accuracy)}`}>
                {s.accuracy === null ? "—" : `${s.accuracy}%`}
              </span>
              <span className="hidden h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10 md:block">
                <span className={`block h-full rounded-full ${accBar(s.accuracy)}`} style={{ width: `${s.accuracy ?? 0}%` }} />
              </span>
            </span>
            <span className="hidden text-right text-sm tabular-nums text-slate-500 dark:text-slate-400 md:block">
              {s.averageTime > 0 ? formatTimeSpent(s.averageTime) : "—"}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );

  const tabs: { key: typeof tab; label: string; icon: React.ReactNode }[] = [
    { key: "topics", label: "Topics", icon: <BookOpen className="h-4 w-4" /> },
    { key: "systems", label: "Systems", icon: <Activity className="h-4 w-4" /> },
    { key: "insights", label: "Insights", icon: <Lightbulb className="h-4 w-4" /> },
  ];

  return (
    <div className={shell} data-testid="page-test-analysis">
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
              : finished
                ? "Performance analysis"
                : `In progress · ${ps.answeredQuestions} of ${ps.totalQuestions} answered`}
          </p>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400" data-testid="text-test-facts">
            {testFacts(questionPaper, questions)}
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
            onClick={() => router.push(`/test-results/${id}`)}
            className="border-slate-200/90 dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:hover:bg-white/10"
          >
            <FileText className="mr-1.5 h-4 w-4" /> Results
          </Button>
        </div>
        )}
      </div>

      {isEmpty ? (
        <EmptyTestNotice />
      ) : (
      <>
      {/* Summary */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className={`${card} p-4 sm:p-5`}>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 sm:text-sm">Accuracy</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            {ps.accuracy === null ? "—" : ps.accuracy}
            {ps.accuracy !== null && <span className="text-base font-normal text-slate-400">%</span>}
          </p>
          {bar(ps.accuracy ?? 0, "bg-green-600")}
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {ps.correctAnswers} right, {ps.incorrectAnswers} wrong
          </p>
        </div>
        <div className={`${card} p-4 sm:p-5`}>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 sm:text-sm">Score</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            {ps.score}
            <span className="text-base font-normal text-slate-400">%</span>
          </p>
          {bar(ps.score, "bg-primary-600")}
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {ps.correctAnswers} of {ps.totalQuestions} correct
          </p>
        </div>
        <div className={`${card} p-4 sm:p-5`}>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 sm:text-sm">Mastery level</p>
          <p className={`mt-1 text-xl font-semibold tracking-tight sm:text-2xl ${mastery ? mastery.tone : "text-slate-400"}`}>
            {mastery ? mastery.label : "Not enough yet"}
          </p>
          {bar(mastery ? (ps.accuracy as number) : 0, mastery ? mastery.bar : "bg-slate-300")}
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {mastery ? "Based on answered questions" : `Answer at least ${MIN_ANSWERED_TO_JUDGE} questions`}
          </p>
        </div>
        <div className={`${card} p-4 sm:p-5`}>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 sm:text-sm">Avg time / question</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            {hasTime ? formatTimeSpent(ps.averageTimePerQuestion) : "—"}
          </p>
          {bar(hasTime ? Math.min(100, (ps.averageTimePerQuestion / 120) * 100) : 0, "bg-slate-400 dark:bg-slate-500")}
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {hasTime
              ? `Total ${formatTimeSpent(ps.totalTimeSpent)}`
              : finished
                ? "No time was recorded for this test"
                : "Counted while you take the test"}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="inline-flex rounded-xl border border-slate-200/90 bg-white p-1 shadow-sm dark:border-white/10 dark:bg-white/5" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
              tab === t.key
                ? "bg-primary-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {tab === "topics" && <AreaList rows={analysis.topics} label="Topic" />}
      {tab === "systems" && <AreaList rows={analysis.systems} label="System" />}
      {tab === "insights" && (
        <div className="grid gap-4 md:grid-cols-2">
          <section className={`${card} p-4 sm:p-5`}>
            <h2 className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
              <CheckCircle2 className="h-4 w-4 text-green-600" /> Strong areas
            </h2>
            {analysis.strong.length ? (
              <ul className="mt-3 space-y-2">
                {analysis.strong.map((a) => (
                  <li key={`${a.system ?? ""}|${a.name}`} className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800 dark:bg-green-500/10 dark:text-green-200">
                    {a.name} <span className="font-semibold tabular-nums">{a.accuracy}%</span>
                    {a.system && <span className="block text-xs opacity-75">{a.system}</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
                None yet. An area needs at least {MIN_ANSWERED_TO_JUDGE} answered questions at {STRONG_FROM}%+ accuracy.
              </p>
            )}
          </section>
          <section className={`${card} p-4 sm:p-5`}>
            <h2 className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
              <AlertCircle className="h-4 w-4 text-amber-500" /> Needs improvement
            </h2>
            {analysis.weak.length ? (
              <ul className="mt-3 space-y-2">
                {analysis.weak.map((a) => (
                  <li key={`${a.system ?? ""}|${a.name}`} className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
                    {a.name} <span className="font-semibold tabular-nums">{a.accuracy}%</span>
                    {a.system && <span className="block text-xs opacity-75">{a.system}</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
                None yet. An area is flagged after at least {MIN_ANSWERED_TO_JUDGE} answered questions below {WEAK_BELOW}% accuracy.
              </p>
            )}
          </section>
          <section className={`${card} p-4 sm:p-5 md:col-span-2`}>
            <h2 className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
              <Lightbulb className="h-4 w-4 text-primary-600" /> Recommendations
            </h2>
            <ol className="mt-3 space-y-2">
              {analysis.tips.map((r, i) => (
                <li key={i} className="flex gap-3 rounded-lg bg-slate-50 px-3 py-2.5 text-sm text-slate-700 dark:bg-white/5 dark:text-slate-300">
                  <span className="grid h-5 w-5 flex-none place-items-center rounded-full bg-[rgba(var(--color-primary-500-rgb),0.15)] text-xs font-semibold text-primary-700 dark:text-primary-300">
                    {i + 1}
                  </span>
                  {r}
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}
      </>
      )}
    </div>
  );
}
