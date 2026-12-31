"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AI_SIMULATION_ENABLED } from "@/app/config/features";
import { AI_TUTOR_DRAFT_KEY } from "@/app/config/ai-tutor";
import { planStatus } from "@/app/components/Billing/billing-format";
import { useBilling } from "@/hooks/useBilling";
import type { LeaderboardEntry } from "@/app/services/launch/types";
import { useRouter } from "next/router";
import {
  ArrowRight,
  Award,
  CalendarDays,
  Flame,
  History,
  Plus,
  Trophy,
  type LucideIcon,
  BarChart3,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Eye,
  GraduationCap,
  Loader2,
  Lock,
  PlayCircle,
  RefreshCw,
  Sparkles,
  Stethoscope,
} from "lucide-react";

import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import {
  studentStatsService,
  studyPlansService,
  type StudentDashboardStats,
  type StudyTask,
} from "@/app/services/student";
import { isSubscriptionUpgradeRequiredError } from "@/app/services/base/api-http-error";
import { authService } from "@/shared/services/auth.service";
import useBillingFeatures from "@/hooks/useBillingFeatures";
import {
  isMedprepSlugAllowed,
  medprepSessionModeToSlug,
} from "@/lib/fyp/medprep-entitlements";
import type { MedPrepModeId } from "@/app/components/medprep-ai/modes";
import {
  medprepSessionService,
  type MedprepSession,
} from "@/lib/fyp/medprep-session-service";
import { getClinicalUserId } from "@/lib/fyp/medprep-user";
import { cn } from "@/shared/utils/cn";
import { scoreTone } from "@/app/utils/score-level";
import { openTestUrl } from "@/app/utils/test-completion";
import {
  dateLabel,
  dayLabel,
  dayLabelInText,
  planStage,
  taskState,
  type TaskState,
} from "@/app/components/Study/study-plan-dates";
import { DashboardInstitutionPanel } from "@/app/components/Dashboard/DashboardInstitutionPanel";
import {
  rankedRows,
  useDashboardAchievements,
} from "@/app/components/Dashboard/DashboardAchievements";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";

type CaseLimitsPayload = {
  hasMedprepAccess: boolean;
  limitPeriod: string;
  modes: unknown[];
};

function formatRelativeUpdated(iso?: string): string | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return null;
  const diffSec = Math.floor((Date.now() - t) / 1000);
  if (diffSec < 45) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

const MODE_VISUAL: Record<
  MedPrepModeId,
  {
    Icon: typeof Stethoscope;
    bar: string;
    iconBg: string;
    iconFg: string;
    resumeBadge: string;
    cardRing: string;
  }
> = {
  "let-me-drive": {
    Icon: Stethoscope,
    bar: "from-rose-500 via-orange-500 to-amber-500",
    iconBg:
      "bg-rose-100 dark:bg-rose-950/50 dark:ring-rose-800/40",
    iconFg: "text-rose-800 dark:text-rose-200",
    resumeBadge:
      "border-rose-200/80 bg-rose-50 text-rose-900 dark:border-rose-800/50 dark:bg-rose-950/45 dark:text-rose-100",
    cardRing: "hover:border-rose-300/80 dark:hover:border-rose-800/60",
  },
  qa: {
    Icon: GraduationCap,
    bar: "from-emerald-500 via-teal-500 to-cyan-500",
    iconBg:
      "bg-emerald-100 dark:bg-emerald-950/50 dark:ring-emerald-800/40",
    iconFg: "text-emerald-800 dark:text-emerald-100",
    resumeBadge:
      "border-emerald-200/80 bg-emerald-50 text-emerald-900 dark:border-emerald-800/50 dark:bg-emerald-950/45 dark:text-emerald-100",
    cardRing: "hover:border-emerald-300/80 dark:hover:border-emerald-800/60",
  },
  "ai-evaluation": {
    Icon: ClipboardCheck,
    bar: "from-indigo-500 via-violet-500 to-purple-600",
    iconBg:
      "bg-indigo-100 dark:bg-indigo-950/50 dark:ring-indigo-800/40",
    iconFg: "text-indigo-800 dark:text-indigo-100",
    resumeBadge:
      "border-indigo-200/80 bg-indigo-50 text-indigo-900 dark:border-indigo-800/50 dark:bg-indigo-950/45 dark:text-indigo-100",
    cardRing: "hover:border-indigo-300/80 dark:hover:border-indigo-800/60",
  },
  "shadow-mode": {
    Icon: Eye,
    bar: "from-cyan-500 via-sky-600 to-blue-700",
    iconBg: "bg-cyan-100 dark:bg-cyan-950/50 dark:ring-cyan-800/40",
    iconFg: "text-cyan-800 dark:text-cyan-100",
    resumeBadge:
      "border-cyan-200/80 bg-cyan-50 text-cyan-900 dark:border-cyan-800/50 dark:bg-cyan-950/45 dark:text-cyan-100",
    cardRing: "hover:border-cyan-300/80 dark:hover:border-cyan-800/60",
  },
};

/** The server scores a test a minute after its time ran out. */
const SCORED_AFTER_MS = 65_000;
const RETRY_MS = 15_000;

export default function StudentDashboardPage() {
  const router = useRouter();
  const [stats, setStats] = useState<StudentDashboardStats | null>(null);
  const [tasks, setTasks] = useState<StudyTask[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [tutorDraft, setTutorDraft] = useState("");
  const [studyPlannerBlocked, setStudyPlannerBlocked] = useState(false);
  const [displayName, setDisplayName] = useState<string>("");
  const [medprepSessions, setMedprepSessions] = useState<MedprepSession[]>([]);
  const [medprepSessionsLoading, setMedprepSessionsLoading] = useState(true);
  const [caseLimits, setCaseLimits] = useState<CaseLimitsPayload | null>(null);

  const { entitlements } = useBillingFeatures();
  const {
    summary: billingSummary,
    loading: billingLoading,
    refresh: refreshBilling,
  } = useBilling();
  const {
    overview: achievementsOverview,
    leaderboard,
    loading: achievementsLoading,
    reload: reloadAchievements,
  } = useDashboardAchievements();

  const hasMedprepModuleAccess = Boolean(
    (entitlements["medprepai.access"] as { enabled?: boolean } | undefined)?.enabled ??
      entitlements["medprepai.modes"] ??
      entitlements["medprepai.access"] ??
      false
  );

  const accessOk =
    caseLimits !== null ? caseLimits.hasMedprepAccess : hasMedprepModuleAccess;

  const refreshMedprepSessions = useCallback(async () => {
    if (!AI_SIMULATION_ENABLED) {
      setMedprepSessions([]);
      setMedprepSessionsLoading(false);
      return;
    }
    const userId = getClinicalUserId(authService.getCurrentUser()) ?? "anonymous";
    if (!userId || userId === "anonymous") {
      setMedprepSessions([]);
      setMedprepSessionsLoading(false);
      return;
    }
    setMedprepSessionsLoading(true);
    try {
      const list = await medprepSessionService.listSessions(userId);
      setMedprepSessions(list);
    } catch {
      setMedprepSessions([]);
    } finally {
      setMedprepSessionsLoading(false);
    }
  }, []);

  useEffect(() => {
    const user = authService.getCurrentUser();
    const userId = getClinicalUserId(user);
    if (AI_SIMULATION_ENABLED && userId && userId !== "anonymous") {
      void fetch(
        `/api/medprep/case-limits?userId=${encodeURIComponent(userId)}`
      )
        .then((r) => r.json())
        .then((j: { success?: boolean; data?: CaseLimitsPayload }) => {
          if (j?.success && j?.data) setCaseLimits(j.data);
        })
        .catch(() => setCaseLimits(null));
    }
  }, []);

  useEffect(() => {
    void refreshMedprepSessions();
    const onFocus = () => void refreshMedprepSessions();
    const onVisible = () => {
      if (document.visibilityState === "visible") void refreshMedprepSessions();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refreshMedprepSessions]);

  const activeMedprepSessions = useMemo(() => {
    const active = medprepSessions.filter((s) => s.status === "ACTIVE");
    const ent = entitlements as Record<string, unknown>;
    return active
      .filter((session) =>
        isMedprepSlugAllowed(
          ent,
          medprepSessionModeToSlug(session.mode),
          accessOk
        )
      )
      .slice(0, 8);
  }, [medprepSessions, entitlements, accessOk]);

  useEffect(() => {
    const u = authService.getCurrentUser();
    const raw =
      (u as { firstName?: string })?.firstName ||
      (u as { name?: string })?.name ||
      (u as { email?: string })?.email;
    setDisplayName(raw?.split("@")[0]?.trim() || "there");
  }, []);

  /** `quiet` keeps what is on the page while loading, and when it fails. */
  const loadAll = async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const [dashResult, tasksResult] = await Promise.allSettled([
        studentStatsService.dashboard(),
        studyPlansService.listTasks({}),
      ]);

      const blocked =
        tasksResult.status === "rejected" &&
        isSubscriptionUpgradeRequiredError(tasksResult.reason);
      setStudyPlannerBlocked(blocked);
      // What was loaded before stays on the page when a refresh fails.
      if (dashResult.status === "fulfilled") setStats(dashResult.value);
      if (tasksResult.status === "fulfilled") setTasks(tasksResult.value ?? []);
      const failed =
        dashResult.status === "rejected" || (tasksResult.status === "rejected" && !blocked);
      if (!quiet || !failed) setLoadFailed(failed);
    } finally {
      if (!quiet) setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  // Achievements and features update themselves.
  useAutoRefresh(() => Promise.all([loadAll(true), refreshBilling(true)]), { every: 60_000 });

  const refreshAll = () => {
    void loadAll();
    void refreshMedprepSessions();
    void reloadAchievements();
    void refreshBilling();
  };

  const plan = stats?.plan.active ?? null;
  const planId = plan?.id;

  /** Tasks of the current plan; those of earlier plans stay on the Study Planner. */
  const planTasks = useMemo(() => {
    const mine = (tasks ?? []).filter((t) => t.studyPlanId === planId);
    const count = (state: TaskState) => mine.filter((t) => taskState(t) === state).length;
    return {
      total: mine.length,
      completed: count("completed"),
      overdue: count("overdue"),
      upcoming: mine
        .filter((t) => ["today", "upcoming"].includes(taskState(t)))
        .sort((a, b) => new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime())
        .slice(0, 3),
    };
  }, [tasks, planId]);

  const goPlannerOrUpsell = (href: string) => {
    if (studyPlannerBlocked) {
      void router.push("/pricing");
      return;
    }
    void router.push(href);
  };

  const inProgress = stats?.tests.inProgress;
  const lastCompleted = stats?.tests.lastTest;
  const lastPercent =
    lastCompleted && lastCompleted.totalQuestions > 0
      ? Math.round((lastCompleted.correct / lastCompleted.totalQuestions) * 100)
      : 0;

  const [now, setNow] = useState(() => Date.now());
  const endsAt = inProgress?.endsAt ? new Date(inProgress.endsAt).getTime() : null;
  const timeUp = endsAt !== null && now >= endsAt;

  // Says when the time of a running test is up, and then fetches its result.
  useEffect(() => {
    if (endsAt === null) return;
    const wait = endsAt - Date.now();
    const timer =
      wait > 0
        ? setTimeout(() => setNow(Date.now()), wait)
        : setTimeout(() => {
            setNow(Date.now());
            void loadAll();
          }, Math.max(wait + SCORED_AFTER_MS, RETRY_MS));
    // Timers stand still while the computer sleeps.
    const onVisible = () => {
      if (!document.hidden) setNow(Date.now());
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [endsAt, now]);

  const points = achievementsOverview?.points;
  const badgeCounts = achievementsOverview?.counts;
  const streak = achievementsOverview?.streak.current ?? 0;

  /** Locked achievement closest to unlocking. */
  const nextBadge = useMemo(() => {
    const locked = (achievementsOverview?.items ?? []).filter(
      (a) => !a.unlocked && a.threshold > 0
    );
    locked.sort((a, b) => b.progress / b.threshold - a.progress / a.threshold);
    return locked[0] ?? null;
  }, [achievementsOverview]);

  const meId = (authService.getCurrentUser() as { id?: string } | null)?.id;
  const rankRows = rankedRows(leaderboard, achievementsOverview, meId, 5);

  const sub = billingSummary?.subscription;

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  const askTutor = (e: React.FormEvent) => {
    e.preventDefault();
    const q = tutorDraft.trim();
    if (q) {
      try {
        sessionStorage.setItem(AI_TUTOR_DRAFT_KEY, q);
      } catch {
        /* storage unavailable: open the tutor without a draft */
      }
    }
    void router.push("/ai-tutor");
  };

  return (
    <div
      className="min-h-full bg-[color:var(--app-bg)] text-[color:var(--app-text)]"
      data-testid="page-dashboard"
    >
      <div className="w-full px-4 pb-12 pt-6 sm:px-6 lg:px-8 lg:pt-8">
        {/* Header */}
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight">
              {greeting}
              {displayName ? `, ${displayName}` : ""}
            </h1>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              {achievementsOverview ? (
                <>
                  <Chip icon={Flame}>{streak}-day streak</Chip>
                  <Chip icon={Award}>
                    Level {points?.level ?? 1} · {points?.total ?? 0} pts
                  </Chip>
                  <Chip icon={Trophy}>
                    {badgeCounts?.unlocked ?? 0} of {badgeCounts?.total ?? 0} badges
                  </Chip>
                </>
              ) : achievementsLoading ? (
                <Skeleton className="h-[26px] w-72 max-w-full rounded-full" />
              ) : null}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Refresh dashboard"
              title="Refresh"
              onClick={refreshAll}
              data-testid="button-refresh-dashboard"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
            </Button>
            <Button asChild>
              <Link href="/test-creation/study-create">
                <Plus className="mr-1.5 h-4 w-4" />
                Create test
              </Link>
            </Button>
          </div>
        </header>

        {loadFailed && !loading && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-100 flex flex-wrap items-center justify-between gap-3"
          >
            <span>
              {stats && tasks
                ? "Your dashboard could not be updated. Check your connection and try again."
                : "Part of your dashboard could not be loaded. Check your connection and try again."}
            </span>
            <Button type="button" variant="outline" size="sm" onClick={refreshAll}>
              Try again
            </Button>
          </div>
        )}

        <DashboardInstitutionPanel />

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          {/* Main column */}
          <div className="min-w-0 space-y-4 xl:col-span-2">
            {/* Continue */}
            {(!lastCompleted || inProgress) && (
            <section
              className={cn(
                SURFACE,
                "flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between",
                inProgress && "border-[rgba(var(--color-primary-500-rgb),0.45)]"
              )}
            >
              {!stats ? (
                loading ? (
                  <div className="min-w-0 flex-1" role="status" aria-label="Loading your tests">
                    <Skeleton className="h-3 w-24" />
                    <Skeleton className="mt-2 h-5 w-64 max-w-full" />
                    <Skeleton className="mt-2 h-4 w-32" />
                  </div>
                ) : (
                  <p className={cn("text-sm", MUTED)}>Your tests could not be loaded.</p>
                )
              ) : inProgress ? (
                <>
                  <div className="min-w-0 flex-1">
                    <p className={cn("text-xs font-medium", MUTED)}>
                      {timeUp ? "Time is up" : endsAt ? "The clock is running" : "Continue where you left off"}
                    </p>
                    <p className="mt-1 truncate text-base font-semibold">{inProgress.name}</p>
                    <p className={cn("mt-0.5 text-sm", MUTED)}>
                      {inProgress.answered} of {inProgress.totalQuestions} answered
                      {endsAt && !timeUp ? ` · ends ${dayLabelInText(endsAt)}` : ""}
                      {timeUp ? " · being scored, the result shows here in about a minute" : ""}
                    </p>
                    <Bar
                      value={
                        inProgress.totalQuestions > 0
                          ? (inProgress.answered / inProgress.totalQuestions) * 100
                          : 0
                      }
                      className="mt-3 max-w-md"
                    />
                  </div>
                  {!timeUp && (
                    <Button
                      onClick={() =>
                        void router.push(
                          endsAt ? openTestUrl(inProgress.id, inProgress.type) : `/test-session/${inProgress.id}`
                        )
                      }
                    >
                      <PlayCircle className="mr-1.5 h-4 w-4" />
                      Continue test
                    </Button>
                  )}
                </>
              ) : (
                <>
                  <div className="min-w-0 flex-1">
                    <p className="text-base font-semibold">
                      {stats.tests.total > 0 ? "No finished tests yet" : "Start your first test"}
                    </p>
                    <p className={cn("mt-0.5 text-sm", MUTED)}>
                      {stats.tests.total > 0
                        ? "Open one of your tests to start answering."
                        : "Pick systems and topics, then practise in tutor or timed mode."}
                    </p>
                  </div>
                  <Button variant="outline" asChild>
                    {stats.tests.total > 0 ? (
                      <Link href="/previous-tests">See my tests</Link>
                    ) : (
                      <Link href="/test-creation/study-create">Build a test</Link>
                    )}
                  </Button>
                </>
              )}
            </section>
            )}

            {/* Latest result */}
            {lastCompleted && (
              <section
                className={cn(SURFACE, "flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between")}
              >
                <div className="min-w-0 flex-1">
                  <p className={cn("text-xs font-medium", MUTED)}>Latest result</p>
                  <p className="mt-1 truncate text-base font-semibold">{lastCompleted.name}</p>
                  <p className={cn("mt-0.5 text-sm", MUTED)}>
                    <span className={cn("font-semibold tabular-nums", scoreTone(lastPercent))}>{lastPercent}%</span>
                    {` · ${lastCompleted.correct} of ${lastCompleted.totalQuestions} correct · finished ${dayLabelInText(lastCompleted.lastUsed)}`}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" asChild>
                    <Link href={`/test-results/${lastCompleted.id}`}>See results</Link>
                  </Button>
                  <Button variant="ghost" asChild>
                    <Link href="/previous-tests">All tests</Link>
                  </Button>
                </div>
              </section>
            )}

            {/* AI Simulation — resume active simulations */}
            {AI_SIMULATION_ENABLED &&
              (medprepSessionsLoading || activeMedprepSessions.length > 0) && (
              <section aria-labelledby="dash-medprep-resume-heading">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2
                      id="dash-medprep-resume-heading"
                      className="text-lg font-semibold text-slate-900 dark:text-white"
                    >
                      Resume clinical simulations
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      Active AI Simulation sessions: continue where you stopped
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {medprepSessionsLoading && (
                      <Loader2
                        className="h-4 w-4 animate-spin text-slate-400 dark:text-slate-500"
                        aria-hidden
                      />
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-slate-600 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
                      onClick={() => void refreshMedprepSessions()}
                    >
                      Sync sessions
                    </Button>
                    <Button variant="outline" size="sm" asChild>
                      <Link href="/ai-simulation">AI Simulation hub</Link>
                    </Button>
                  </div>
                </div>

                {medprepSessionsLoading && activeMedprepSessions.length === 0 ? (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {[0, 1, 2].map((k) => (
                      <div
                        key={k}
                        className="h-[7.25rem] animate-pulse rounded-xl border border-slate-100 bg-slate-100/80 dark:border-white/10 dark:bg-white/10"
                      />
                    ))}
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {activeMedprepSessions.map((session) => {
                      const slug = medprepSessionModeToSlug(session.mode) as MedPrepModeId;
                      const vis = MODE_VISUAL[slug];
                      const ModeIcon = vis.Icon;
                      const updated = formatRelativeUpdated(session.updatedAt);
                      const href = medprepSessionService.getContinueUrl(session);
                      const modeLabel =
                        session.mode === "PRACTICE"
                          ? "Practice"
                          : session.mode === "LEARNING"
                            ? "Learning"
                            : session.mode === "SHADOW"
                              ? "Shadow"
                              : "Evaluation";

                      return (
                        <Link
                          key={session.id}
                          href={href}
                          className={cn(
                            "group relative flex flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white p-4 shadow-sm ring-1 ring-slate-950/[0.04] transition-all hover:shadow-md dark:border-white/10 dark:bg-white/5 dark:backdrop-blur-md dark:ring-white/5",
                            vis.cardRing
                          )}
                        >
                          <div
                            className={cn(
                              "absolute inset-x-0 top-0 h-1 bg-gradient-to-r opacity-90",
                              vis.bar
                            )}
                          />
                          <div className="flex items-start justify-between gap-3 pt-1">
                            <div
                              className={cn(
                                "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ring-1 ring-black/5 dark:ring-white/10",
                                vis.iconBg
                              )}
                            >
                              <ModeIcon
                                className={cn("h-5 w-5", vis.iconFg)}
                                aria-hidden
                              />
                            </div>
                            <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-primary-600 dark:text-slate-500 dark:group-hover:text-primary-400" />
                          </div>
                          <p className="mt-3 line-clamp-2 text-sm font-semibold leading-snug text-slate-900 dark:text-white">
                            {session.title || session.caseId || "Clinical case"}
                          </p>
                          <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
                            <span
                              className={cn(
                                "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide",
                                vis.resumeBadge
                              )}
                            >
                              {modeLabel}
                            </span>
                            {updated && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                <Clock className="h-3 w-3" aria-hidden />
                                {updated}
                              </span>
                            )}
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* Numbers */}
            <section
              aria-label="Your numbers"
              className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[color:var(--app-border)] bg-[color:var(--app-border)] sm:grid-cols-4"
            >
              {[
                {
                  label: "Accuracy",
                  value: stats?.questionScore.attempted
                    ? `${Math.round(stats.questionScore.percent)}%`
                    : "–",
                  hint: stats?.questionScore.attempted
                    ? `${stats.questionScore.correct} of ${stats.questionScore.attempted} in finished tests`
                    : "No finished tests yet",
                },
                {
                  label: "QBank seen",
                  value: `${Math.round(stats?.qbankUsage.percent ?? 0)}%`,
                  hint: `${stats?.qbankUsage.used ?? 0} of ${stats?.qbankUsage.total ?? 0} questions`,
                },
                {
                  label: "Tests completed",
                  value: String(stats?.tests.completed ?? 0),
                  hint: `${stats?.tests.total ?? 0} started`,
                },
                {
                  label: "Bookmarks",
                  value: String(stats?.bookmarks ?? 0),
                  hint: "Saved for review",
                },
              ].map((m) => (
                <div
                  key={m.label}
                  className="bg-[color:var(--app-surface)] px-5 py-4"
                  data-testid={`card-stat-${m.label.toLowerCase().replace(/\s+/g, "-")}`}
                >
                  <p className={cn("text-xs font-medium", MUTED)}>{m.label}</p>
                  {stats || !loading ? (
                    <>
                      <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">
                        {stats ? m.value : "–"}
                      </p>
                      <p className={cn("mt-0.5 text-xs", MUTED)}>{stats ? m.hint : "Not loaded"}</p>
                    </>
                  ) : (
                    <>
                      <Skeleton className="mt-2 h-6 w-14" />
                      <Skeleton className="mt-2 h-3 w-24 max-w-full" />
                    </>
                  )}
                </div>
              ))}
            </section>

            {/* Quick start */}
            <section aria-labelledby="dash-quick-start">
              <h2 id="dash-quick-start" className="mb-2 text-sm font-semibold">
                Quick start
              </h2>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {[
                  { title: "Mock exams", href: "/mock-exams", icon: ClipboardList },
                  { title: "Past tests", href: "/previous-tests", icon: History },
                  { title: "Performance", href: "/performance", icon: BarChart3 },
                  { title: "Study planner", href: "/study-planner", icon: CalendarDays },
                ].map((item) => (
                  <button
                    key={item.title}
                    type="button"
                    onClick={() =>
                      item.href === "/study-planner"
                        ? goPlannerOrUpsell(item.href)
                        : void router.push(item.href)
                    }
                    className={cn(
                      SURFACE,
                      "group flex items-center gap-3 px-4 py-3 text-left text-sm font-medium transition-colors hover:border-[rgba(var(--color-primary-500-rgb),0.45)] hover:bg-[color:var(--app-elevated)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-primary-500)]"
                    )}
                  >
                    <span className={ICON_BOX}>
                      <item.icon className="h-4 w-4" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1 truncate">{item.title}</span>
                    {item.href === "/study-planner" && studyPlannerBlocked && (
                      <Lock className={cn("h-3.5 w-3.5", MUTED)} aria-label="Needs a plan upgrade" />
                    )}
                  </button>
                ))}
              </div>
            </section>

            {/* Achievements */}
            <section className={cn(SURFACE, "p-5")} aria-labelledby="dash-achievements">
              <div className="flex items-center justify-between gap-3">
                <h2 id="dash-achievements" className="text-sm font-semibold">
                  Achievements
                </h2>
                <Link
                  href="/achievements"
                  className="text-sm font-medium text-[color:var(--color-primary-600)] hover:underline dark:text-[color:var(--color-primary-400)]"
                >
                  View all
                </Link>
              </div>
              {!achievementsOverview ? (
                achievementsLoading ? (
                  <Skeleton className="mt-4 h-12" />
                ) : (
                  <p className={cn("mt-2 text-sm", MUTED)}>Your achievements could not be loaded.</p>
                )
              ) : (
                <div className="mt-3 grid gap-5 md:grid-cols-2">
                  <div className="min-w-0">
                    <p className={cn("text-xs font-medium", MUTED)}>Next badge</p>
                    {nextBadge ? (
                      <>
                        <p className="mt-1 truncate text-sm font-medium">{nextBadge.title}</p>
                        <Bar
                          value={(nextBadge.progress / nextBadge.threshold) * 100}
                          className="mt-2"
                        />
                        <p className={cn("mt-1 text-xs", MUTED)}>
                          {Math.min(nextBadge.progress, nextBadge.threshold)} of {nextBadge.threshold} ·{" "}
                          {nextBadge.description}
                        </p>
                      </>
                    ) : (
                      <p className="mt-1 text-sm">Every badge unlocked.</p>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className={cn("text-xs font-medium", MUTED)}>Recently unlocked</p>
                    {(achievementsOverview?.recent ?? []).length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {(achievementsOverview?.recent ?? []).slice(0, 4).map((r) => (
                          <span
                            key={r.id}
                            className="inline-flex items-center gap-1.5 rounded-full bg-[rgba(var(--color-primary-500-rgb),0.1)] px-2.5 py-1 text-xs font-medium text-[color:var(--color-primary-700)] dark:text-[color:var(--color-primary-300)]"
                          >
                            <Trophy className="h-3 w-3" aria-hidden />
                            {r.achievement?.title ?? "Badge"}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className={cn("mt-1 text-sm", MUTED)}>
                        Answer questions and finish tests to earn badges.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Side column */}
          <aside className="min-w-0 space-y-4">
            {/* Study plan */}
            <section className={cn(SURFACE, "p-5")} aria-labelledby="dash-plan">
              <div className="flex items-center justify-between gap-3">
                <h2 id="dash-plan" className="text-sm font-semibold">
                  Study plan
                </h2>
                <button
                  type="button"
                  onClick={() => goPlannerOrUpsell("/study-planner")}
                  className="text-sm font-medium text-[color:var(--color-primary-600)] hover:underline dark:text-[color:var(--color-primary-400)]"
                >
                  {studyPlannerBlocked ? "View plans" : "Open"}
                </button>
              </div>
              {studyPlannerBlocked ? (
                <p className={cn("mt-2 text-sm", MUTED)}>
                  The study planner is included on plans with planner access.
                </p>
              ) : !stats || !tasks ? (
                loading ? (
                  <Skeleton className="mt-3 h-12" />
                ) : (
                  <p className={cn("mt-2 text-sm", MUTED)}>Your study plan could not be loaded.</p>
                )
              ) : !plan ? (
                <p className={cn("mt-2 text-sm", MUTED)}>
                  No study plan yet. Open the planner to set one up.
                </p>
              ) : (
                <>
                  <p className={cn("mt-1 truncate text-xs", MUTED)}>{plan.name}</p>
                  {planStage(plan) !== "running" && (
                    <p className={cn("mt-1 text-xs", MUTED)}>
                      {planStage(plan) === "ahead"
                        ? `Starts ${dateLabel(plan.startDate)}`
                        : `Ended ${dateLabel(plan.endDate)}. Open the planner to extend it or start a new one.`}
                    </p>
                  )}
                  <div className="mt-2 flex items-baseline justify-between gap-2 text-sm">
                    <span>
                      {planTasks.completed} of {planTasks.total} tasks done
                    </span>
                    {planTasks.overdue > 0 && (
                      <Link
                        href="/study-planner"
                        className="text-xs font-medium text-amber-700 underline-offset-2 hover:underline dark:text-amber-400"
                      >
                        {planTasks.overdue} overdue
                      </Link>
                    )}
                  </div>
                  <Bar
                    value={planTasks.total ? (planTasks.completed / planTasks.total) * 100 : 0}
                    className="mt-2"
                  />
                  {planTasks.upcoming.length === 0 ? (
                    <p className={cn("mt-3 text-sm", MUTED)}>No upcoming tasks.</p>
                  ) : (
                    <ul className="mt-3 divide-y divide-[color:var(--app-border)]">
                      {planTasks.upcoming.map((t) => (
                        <li key={t.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                          <span className="truncate">{t.title}</span>
                          <span className={cn("shrink-0 text-xs", MUTED)}>
                            {dayLabel(t.scheduledFor)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </section>

            {/* AI Tutor */}
            <section className={cn(SURFACE, "p-5")} aria-labelledby="dash-tutor">
              <h2 id="dash-tutor" className="flex items-center gap-2 text-sm font-semibold">
                <Sparkles className="h-4 w-4 text-[color:var(--color-primary-500)]" aria-hidden />
                Ask AI Tutor
              </h2>
              <form onSubmit={askTutor} className="mt-3 flex gap-2">
                <input
                  value={tutorDraft}
                  onChange={(e) => setTutorDraft(e.target.value)}
                  placeholder="Explain the ECG changes in a STEMI"
                  aria-label="Question for the AI Tutor"
                  className="h-9 min-w-0 flex-1 rounded-lg border border-[color:var(--app-border)] bg-[color:var(--app-bg)] px-3 text-sm placeholder:text-[color:var(--app-muted)] focus:outline-none focus:ring-2 focus:ring-[color:var(--color-primary-500)]"
                />
                <Button type="submit" size="icon" aria-label="Ask the AI Tutor">
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </form>
            </section>

            {/* Leaderboard */}
            <section className={cn(SURFACE, "p-5")} aria-labelledby="dash-leaderboard">
              <div className="flex items-center justify-between gap-3">
                <h2 id="dash-leaderboard" className="text-sm font-semibold">
                  Leaderboard
                </h2>
                <Link
                  href="/achievements#leaderboard"
                  className="text-sm font-medium text-[color:var(--color-primary-600)] hover:underline dark:text-[color:var(--color-primary-400)]"
                >
                  Full ranking
                </Link>
              </div>
              {rankRows.length === 0 ? (
                <p className={cn("mt-2 text-sm", MUTED)}>
                  {achievementsLoading
                    ? "Loading…"
                    : achievementsOverview
                      ? "No rankings yet."
                      : "The leaderboard could not be loaded."}
                </p>
              ) : (
                <ol className="mt-2 divide-y divide-[color:var(--app-border)]">
                  {rankRows.map(({ rank, entry }) => (
                    <LeaderRow
                      key={entry.userId}
                      rank={rank}
                      entry={entry}
                      isMe={entry.userId === meId}
                    />
                  ))}
                </ol>
              )}
            </section>

            {/* Subscription */}
            <section className={cn(SURFACE, "flex items-center justify-between gap-3 px-5 py-4")}>
              <div className="min-w-0">
                <p className={cn("text-xs font-medium", MUTED)}>Your plan</p>
                {billingSummary ? (
                  <p className="mt-0.5 truncate text-sm font-semibold">
                    {sub?.plan?.name ?? "No plan yet"}
                    {sub && (
                      <span className={cn("ml-2 text-xs font-normal", MUTED)}>
                        {planStatus(billingSummary).label}
                      </span>
                    )}
                  </p>
                ) : billingLoading ? (
                  <Skeleton className="mt-1.5 h-4 w-28" />
                ) : (
                  <p className={cn("mt-0.5 text-sm", MUTED)}>Could not be loaded</p>
                )}
              </div>
              <Button variant="outline" size="sm" asChild>
                {billingSummary && !sub ? (
                  <Link href="/pricing">See plans</Link>
                ) : (
                  <Link href="/billing">Manage</Link>
                )}
              </Button>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}

const SURFACE =
  "rounded-xl border border-[color:var(--app-border)] bg-[color:var(--app-surface)]";
const MUTED = "text-[color:var(--app-muted)]";
const ICON_BOX =
  "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[rgba(var(--color-primary-500-rgb),0.12)] text-[color:var(--color-primary-600)] dark:text-[color:var(--color-primary-400)]";

function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn("animate-pulse rounded-lg bg-[color:var(--app-elevated)] dark:bg-white/10", className)}
    />
  );
}

function Chip({ icon: Icon, children }: { icon: LucideIcon; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[color:var(--app-border)] bg-[color:var(--app-surface)] px-2.5 py-1 text-xs font-medium">
      <Icon className="h-3.5 w-3.5 text-[color:var(--color-primary-500)]" aria-hidden />
      {children}
    </span>
  );
}

function Bar({ value, className }: { value: number; className?: string }) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div
      className={cn("h-1.5 overflow-hidden rounded-full bg-[color:var(--app-elevated)] dark:bg-white/10", className)}
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className="h-full rounded-full bg-[color:var(--color-primary-500)] transition-[width] duration-500"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

function LeaderRow({
  rank,
  entry,
  isMe,
}: {
  rank: number;
  entry: LeaderboardEntry;
  isMe: boolean;
}) {
  const name = isMe
    ? "You"
    : [entry.user?.firstName, entry.user?.lastName].filter(Boolean).join(" ") || "Learner";
  return (
    <li
      className={cn(
        "flex items-center gap-3 py-2 text-sm",
        isMe && "font-semibold text-[color:var(--color-primary-600)] dark:text-[color:var(--color-primary-400)]"
      )}
    >
      <span className={cn("w-5 text-right text-xs tabular-nums", !isMe && MUTED)}>{rank}</span>
      <span className="min-w-0 flex-1 break-words">{name}</span>
      <span className="tabular-nums">{entry.total}</span>
    </li>
  );
}
