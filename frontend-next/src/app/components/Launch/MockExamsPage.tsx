"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/router";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { Progress } from "@/shared/ui/progress";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/shared/ui/alert-dialog";
import {
  ClipboardList,
  Timer,
  Play,
  History,
  Loader2,
  ListChecks,
  CheckCircle2,
  Clock,
} from "lucide-react";
import {
  mockExamsService,
  type MockExam,
  type MockExamAttempt,
} from "@/app/services/launch";
import { useToast } from "@/shared/ui/use-toast";
import { toastApiError } from "@/app/services/base/api-http-error";
import { openTestUrl } from "@/app/utils/test-completion";
import {
  STUDY_FEATURE_KEYS,
  useStudyFeatureGate,
} from "@/hooks/useSubscriptionUpgradeModal";
import { APP_GLASS_CARD, APP_PAGE_PADDING, APP_PAGE_SHELL } from "@/app/config/app-shell";
import { cn } from "@/shared/utils/cn";

const DIFF_COLORS: Record<string, string> = {
  easy: "bg-green-50 text-green-700 dark:bg-green-500/15 dark:text-green-300",
  medium: "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  hard: "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300",
  mixed: "bg-[rgba(var(--color-primary-500-rgb),0.12)] text-primary-700 dark:text-primary-300",
};
const DIFF_FALLBACK = "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300";
const titleCase = (v?: string) => (v ? v.charAt(0).toUpperCase() + v.slice(1).toLowerCase() : "");

/** "45 min", "2h", "2h 59m" */
function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)}h${rest ? ` ${rest}m` : ""}`;
}

const questionCount = (n: number) => `${n} ${n === 1 ? "question" : "questions"}`;

/** Time ran out before the student answered anything. */
const isUnanswered = (a: MockExamAttempt) => a.status === "COMPLETED" && a.answeredQuestions === 0;

export default function MockExamsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { ensureAccess, handleSubscriptionError, UpgradeModal } = useStudyFeatureGate(
    STUDY_FEATURE_KEYS.createTest,
    "Mock Exams"
  );
  const [tab, setTab] = useState<"available" | "history">("available");
  const [exams, setExams] = useState<MockExam[]>([]);
  const [attempts, setAttempts] = useState<MockExamAttempt[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [starting, setStarting] = useState<string | null>(null);
  const [toStart, setToStart] = useState<MockExam | null>(null);
  const openAttempt = attempts.find((a) => a.status === "IN_PROGRESS" && a.questionPaperId);

  const load = async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const [e, a] = await Promise.all([
        mockExamsService.list(),
        mockExamsService.myAttempts(),
      ]);
      setExams(Array.isArray(e) ? e : []);
      setAttempts(Array.isArray(a) ? a : []);
    } catch {
      setExams([]);
      setAttempts([]);
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const resume = (attempt: MockExamAttempt) =>
    void router.push(openTestUrl(attempt.questionPaperId!, "mock"));

  const askToStart = (exam: MockExam) => {
    if (ensureAccess({ requireSubscription: true })) setToStart(exam);
  };

  const onStart = async (exam: MockExam) => {
    setStarting(exam.id);
    try {
      const { questionPaperId } = await mockExamsService.start(exam.id);
      router.push(openTestUrl(questionPaperId, "mock"));
    } catch (e) {
      if (handleSubscriptionError(e, "Mock Exams")) return;
      toastApiError(toast, e, "Couldn’t start exam");
      // Another tab may have started an exam: show what is open now.
      void load();
    } finally {
      setStarting(null);
    }
  };

  return (
    <div className={cn(APP_PAGE_SHELL, APP_PAGE_PADDING, "space-y-6")}>
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[color:var(--app-text)]">
            Mock Exams
          </h1>
          <p className="mt-1 text-sm text-[color:var(--app-muted)]">
            Timed exams. The clock starts when you press Start exam, and explanations open when you finish.
          </p>
        </div>
        <div
          className="inline-flex rounded-lg border border-[color:var(--app-border)] bg-[color:var(--app-surface)] p-1"
          role="tablist"
        >
          {([
            { key: "available", label: "Available", icon: <ClipboardList className="h-4 w-4" /> },
            { key: "history", label: `My history${attempts.length ? ` (${attempts.length})` : ""}`, icon: <History className="h-4 w-4" /> },
          ] as const).map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                tab === t.key
                  ? "bg-[color:var(--app-elevated)] text-[color:var(--app-text)] ring-1 ring-[color:var(--app-border)] dark:bg-white/10"
                  : "text-[color:var(--app-muted)] hover:text-[color:var(--app-text)]"
              )}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center p-12 text-muted-foreground">
          <Loader2 className="animate-spin mr-2" /> Loading…
        </div>
      ) : loadFailed ? (
        <Card className={cn(APP_GLASS_CARD)} role="alert">
          <CardContent className="p-12 text-center text-sm text-[color:var(--app-muted)]">
            <p>Mock exams could not be loaded. Check your connection and try again.</p>
            <Button variant="outline" size="sm" className="mt-4" onClick={() => void load()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : tab === "available" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {openAttempt && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[rgba(var(--color-primary-500-rgb),0.45)] bg-[rgba(var(--color-primary-500-rgb),0.08)] px-4 py-3 md:col-span-2 lg:col-span-3"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[color:var(--app-text)]">
                  You have an exam in progress: {openAttempt.mockExam?.title ?? "Mock exam"}
                </p>
                <p className="mt-0.5 text-sm text-[color:var(--app-muted)]">
                  {openAttempt.endsAt
                    ? `The clock is running until ${new Date(openAttempt.endsAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}. `
                    : ""}
                  Finish it before you start another one.
                </p>
              </div>
              <Button size="sm" className="gap-2" onClick={() => resume(openAttempt)}>
                <Play className="h-4 w-4" aria-hidden />
                Resume exam
              </Button>
            </div>
          )}
          {exams.length === 0 ? (
            <Card className={cn(APP_GLASS_CARD, "md:col-span-2 lg:col-span-3")}>
              <CardContent className="p-12 text-center text-muted-foreground">
                <ClipboardList className="mx-auto mb-3 text-gray-300" size={42} />
                <p className="font-medium">No mock exams available right now.</p>
                <p className="text-xs">
                  Your educators will publish exams here soon.
                </p>
              </CardContent>
            </Card>
          ) : (
            exams.map((e) => (
              <Card
                key={e.id}
                className={cn(
                  APP_GLASS_CARD,
                  "flex flex-col transition-colors hover:border-[rgba(var(--color-primary-500-rgb),0.45)]"
                )}
              >
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle className="text-base font-semibold leading-tight">
                      {e.title}
                    </CardTitle>
                    <span
                      className={cn(
                        "inline-flex flex-none rounded-full px-2.5 py-0.5 text-xs font-semibold",
                        DIFF_COLORS[e.difficulty?.toLowerCase()] ?? DIFF_FALLBACK
                      )}
                    >
                      {titleCase(e.difficulty)}
                    </span>
                  </div>
                  {e.description && (
                    <p className="mt-1 line-clamp-3 text-sm text-[color:var(--app-muted)]">
                      {e.description}
                    </p>
                  )}
                </CardHeader>
                <CardContent className="flex-1 flex flex-col justify-between space-y-3">
                  <div className="flex items-center gap-4 text-sm text-[color:var(--app-muted)]">
                    <span className="inline-flex items-center gap-1.5">
                      <ListChecks className="h-4 w-4" aria-hidden />
                      {questionCount(e.totalQuestions)}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Timer className="h-4 w-4" aria-hidden />
                      {formatMinutes(e.durationMinutes)}
                    </span>
                  </div>
                  <Button
                    onClick={() =>
                      openAttempt?.mockExamId === e.id ? resume(openAttempt) : askToStart(e)
                    }
                    disabled={
                      starting !== null || (!!openAttempt && openAttempt.mockExamId !== e.id)
                    }
                    variant="outline"
                    className="w-full gap-2"
                  >
                    {starting === e.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Play className="h-4 w-4" />
                    )}
                    {openAttempt?.mockExamId === e.id ? "Resume exam" : "Start exam"}
                  </Button>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {attempts.length === 0 ? (
            <Card className={cn(APP_GLASS_CARD)}>
              <CardContent className="p-12 text-center text-muted-foreground">
                <History className="mx-auto mb-3 text-gray-300" size={42} />
                <p className="font-medium">No attempts yet.</p>
                <p className="text-xs">Start your first mock exam to see results.</p>
              </CardContent>
            </Card>
          ) : (
            attempts.map((a) => (
              <Card key={a.id} className={cn(APP_GLASS_CARD)}>
                <CardContent className="p-4 flex items-center gap-4 flex-wrap">
                  <div className="min-w-0 flex-1 basis-full sm:basis-0">
                    <p className="font-semibold break-words">
                      {a.mockExam?.title ?? "Mock exam"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(a.startedAt).toLocaleString()}
                    </p>
                    {a.status === "COMPLETED" && (
                      <Progress value={a.scorePercent} className="h-1.5 mt-2 max-w-md" />
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    {a.status === "COMPLETED" && (<>
                    <div className="text-center">
                      <p className="text-xs text-muted-foreground">Score</p>
                      <p className="font-bold text-lg">
                        {a.scorePercent.toFixed(0)}%
                      </p>
                    </div>
                    <div className="text-center">
                      <p className="text-xs text-muted-foreground">Correct</p>
                      <p className="font-bold text-lg flex items-center gap-1">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        {a.correctAnswers}/{a.totalQuestions}
                      </p>
                    </div>
                    <div className="text-center">
                      <p className="text-xs text-muted-foreground">Time</p>
                      <p className="font-bold text-lg flex items-center gap-1">
                        <Clock className="h-4 w-4 text-rose-600" />
                        {a.timeSpentSeconds < 60
                          ? `${a.timeSpentSeconds}s`
                          : formatMinutes(Math.floor(a.timeSpentSeconds / 60))}
                      </p>
                    </div>
                    </>)}
                    <Badge
                      className={
                        a.status === "COMPLETED" && !isUnanswered(a)
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/35 dark:text-emerald-200"
                          : a.status === "IN_PROGRESS"
                            ? "bg-amber-100 text-amber-800 dark:bg-amber-900/35 dark:text-amber-200"
                            : "bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-300"
                      }
                    >
                      {isUnanswered(a) ? "Not answered" : titleCase(a.status.replace("_", " "))}
                    </Badge>
                    {a.questionPaperId && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          void router.push(
                            a.status === "IN_PROGRESS"
                              ? openTestUrl(a.questionPaperId!, "mock")
                              : `/test-results/${a.questionPaperId}`
                          )
                        }
                      >
                        {a.status === "IN_PROGRESS" ? "Resume" : "Results"}
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}
      <AlertDialog open={toStart !== null} onOpenChange={(open) => !open && setToStart(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Start {toStart?.title}?</AlertDialogTitle>
            <AlertDialogDescription>
              {toStart &&
                `${questionCount(toStart.totalQuestions)} in ${formatMinutes(toStart.durationMinutes)}. The clock starts right away and can't be paused.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Not now</AlertDialogCancel>
            <AlertDialogAction onClick={() => toStart && void onStart(toStart)}>
              Start exam
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {UpgradeModal}
    </div>
  );
}
