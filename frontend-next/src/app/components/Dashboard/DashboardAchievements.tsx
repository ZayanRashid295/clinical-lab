"use client";

import Link from "next/link";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AI_SIMULATION_ENABLED } from "@/app/config/features";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/ui/card";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Progress } from "@/shared/ui/progress";
import { Tabs, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import type { LucideIcon } from "lucide-react";
import {
  Trophy,
  Flame,
  Sparkles,
  Star,
  Award,
  Lock,
  CheckCircle2,
  Crown,
  Target,
  Medal,
  BookOpen,
  Users,
  TrendingUp,
  GraduationCap,
  Flag,
  Clock,
  ArrowRight,
} from "lucide-react";
import {
  achievementsService,
  type AchievementsOverview,
  type AchievementWithProgress,
  type AchievementMetric,
} from "@/app/services/launch";
import type { Achievement, LeaderboardEntry } from "@/app/services/launch/types";
import { UserIdentity } from "@/shared/components/Common/UserIdentity";
import { useRealtimeEvent } from "@/app/services/realtime/use-realtime-room";
import { getSocket } from "@/app/services/realtime/socket";
import { authService } from "@/shared";
import { cn } from "@/shared/utils/cn";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";

const CATEGORY_LABEL: Record<string, string> = {
  STUDY: "Study",
  STREAK: "Streak",
  PROGRESS: "Progress",
  COMMUNITY: "Community",
  MASTERY: "Mastery",
  MILESTONE: "Milestone",
};

const CATEGORY_ICON: Record<string, LucideIcon> = {
  STUDY: BookOpen,
  STREAK: Flame,
  PROGRESS: TrendingUp,
  COMMUNITY: Users,
  MASTERY: GraduationCap,
  MILESTONE: Flag,
};

const dayWord = (n: number) => (n === 1 ? "day" : "days");

type BadgeFilter = "all" | "unlocked" | "started" | "not-started";

const BADGE_FILTERS: { value: BadgeFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "unlocked", label: "Unlocked" },
  { value: "started", label: "In progress" },
  { value: "not-started", label: "Not started" },
];

/** Places shown before "Show all", on a phone and on larger screens. */
const PHONE_PLACES = 5;
const DESKTOP_PLACES = 10;

/** Badges shown on a phone before "Show all". */
const PHONE_BADGES = 6;

function formatUnlockDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

const CREATE_TEST = "/test-creation/study-create";

/** Where a student can work on a badge. */
const METRIC_LINK: Partial<Record<AchievementMetric, { label: string; href: string }>> = {
  QUESTIONS_ANSWERED: { label: "Create a test", href: CREATE_TEST },
  CORRECT_ANSWERS: { label: "Create a test", href: CREATE_TEST },
  TESTS_COMPLETED: { label: "Create a test", href: CREATE_TEST },
  STREAK_DAYS: { label: "Study today", href: CREATE_TEST },
  STUDY_MINUTES: { label: "Create a test", href: CREATE_TEST },
  DISCUSSION_POSTS: { label: "Open discussions", href: "/discussions" },
  AI_TUTOR_MESSAGES: { label: "Ask the AI Tutor", href: "/ai-tutor" },
  STUDY_TASKS_COMPLETED: { label: "Open study planner", href: "/study-planner" },
  STUDY_GROUP_POSTS: { label: "Open study groups", href: "/study-groups" },
  STUDY_GROUPS_JOINED: { label: "Open study groups", href: "/study-groups" },
  QUESTION_REPORTS_SUBMITTED: { label: "How to report", href: "/my-reports" },
  FEEDBACK_TICKETS_SUBMITTED: { label: "Send feedback", href: "/feedback" },
  MOCK_EXAMS_COMPLETED: { label: "See mock exams", href: "/mock-exams" },
};

/** Share of a badge that is done, 0 to 1. */
const doneShare = (a: AchievementWithProgress) =>
  Math.min(1, a.progress / Math.max(1, a.threshold));

/** Closest to unlocking first, then the unlocked ones, latest first. */
function compareBadges(a: AchievementWithProgress, b: AchievementWithProgress): number {
  if (a.unlocked !== b.unlocked) return a.unlocked ? 1 : -1;
  if (a.unlocked) return (b.unlockedAt ?? "").localeCompare(a.unlockedAt ?? "");
  return doneShare(b) - doneShare(a) || a.points - b.points;
}

/** Drop badges that can't be earned while AI Simulation is off. */
function hideDisabledModuleAchievements(o: AchievementsOverview): AchievementsOverview {
  const hidden = (metric?: string) =>
    !AI_SIMULATION_ENABLED && metric === "MEDPREP_CONVERSATIONS";
  const items = o.items.filter((i) => !hidden(i.metric));
  return {
    ...o,
    items,
    counts: {
      unlocked: items.filter((i) => i.unlocked).length,
      total: items.length,
    },
    recent: o.recent.filter((r) => !hidden(r.achievement?.metric)),
  };
}

interface LeaderboardBroadcast {
  entries: LeaderboardEntry[];
  generatedAt?: string;
}

export function useDashboardAchievements() {
  const [overview, setOverview] = useState<AchievementsOverview | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [live, setLive] = useState(false);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const [o, l] = await Promise.all([
        achievementsService.overview(),
        achievementsService.leaderboard(25),
      ]);
      setOverview(o ? hideDisabledModuleAchievements(o) : o);
      setLeaderboard(Array.isArray(l) ? (l as LeaderboardEntry[]) : []);
    } catch {
      /* keep what was already loaded; pages say so when there is nothing */
    } finally {
      if (!quiet) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Changes arrive over the live connection; without it they are asked for.
  useAutoRefresh(() => load(true), { every: live ? 0 : 60_000 });

  const rankTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (rankTimer.current) clearTimeout(rankTimer.current);
  }, []);

  useRealtimeEvent<LeaderboardBroadcast>("leaderboard:update", (payload) => {
    if (!payload?.entries?.length) return;
    setLeaderboard(payload.entries);
    // Below the rows sent, only the server knows the place. Everyone gets this event, so
    // wait a moment: several updates need one request, and not all students ask at once.
    const meId = authService.getCurrentUser?.()?.id;
    if (!overview?.rank || payload.entries.some((e) => e.userId === meId)) return;
    if (rankTimer.current) return;
    rankTimer.current = setTimeout(() => {
      rankTimer.current = null;
      achievementsService
        .myRank()
        .then(({ rank }) => setOverview((o) => (o ? { ...o, rank } : o)))
        .catch(() => undefined);
    }, 2000 + Math.random() * 6000);
  });

  useRealtimeEvent("achievements:updated", () => {
    void load(true);
  });

  useEffect(() => {
    const tick = () => {
      const s = getSocket();
      setLive(!!s?.connected);
    };
    tick();
    const s = getSocket();
    if (!s) return;
    const onC = () => setLive(true);
    const onD = () => setLive(false);
    s.on("connect", onC);
    s.on("disconnect", onD);
    return () => {
      s.off("connect", onC);
      s.off("disconnect", onD);
    };
  }, []);

  return { overview, leaderboard, loading, live, reload: load };
}

/** 1st, 2nd, 3rd, 4th … 11th, 21st */
export function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${teen ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

/** The leaderboard with places; the student is added at the end when ranked below the first rows. */
export function rankedRows(
  leaderboard: LeaderboardEntry[],
  overview: AchievementsOverview | null,
  meId: string | undefined,
  first = leaderboard.length
): { rank: number; entry: LeaderboardEntry }[] {
  // Equal points share a place: 1, 1, 3.
  const all = leaderboard.map((entry) => ({
    rank: leaderboard.findIndex((e) => e.total === entry.total) + 1,
    entry,
  }));
  const rows = all.slice(0, first);
  if (!meId || rows.some((r) => r.entry.userId === meId)) return rows;
  const mine = all.find((r) => r.entry.userId === meId);
  if (mine) return [...rows, mine];
  if (!overview?.rank || rows.length === 0) return rows;
  const user = authService.getCurrentUser() as LeaderboardEntry["user"] | null;
  const { total, level } = overview.points;
  // The saved place can be older than the list.
  const last = leaderboard[leaderboard.length - 1];
  const rank = total < last.total ? Math.max(overview.rank, all.length + 1) : overview.rank;
  return [
    ...rows,
    { rank, entry: { userId: meId, total, level, user: user ?? undefined } },
  ];
}

function streakHint(streak: AchievementsOverview["streak"]): string {
  if (streak.studiedToday) return "Today counts. Come back tomorrow.";
  return streak.current > 0
    ? "Study today to keep your streak."
    : "Answer a question to start a streak.";
}

export function AchievementsProgressSummary({
  overview,
  loading,
}: {
  overview: AchievementsOverview | null;
  loading: boolean;
}) {
  if (loading && !overview) {
    return (
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((k) => (
          <div
            key={k}
            className="h-[7.5rem] animate-pulse rounded-xl border border-slate-100 bg-slate-100/80 dark:border-white/10 dark:bg-white/10"
          />
        ))}
      </section>
    );
  }

  if (!overview) return null;

  const pts = overview.points;
  const levelProgress = pts.progressToNextLevel ?? 0;
  const badgePct =
    overview.counts.total > 0
      ? Math.round((overview.counts.unlocked / overview.counts.total) * 100)
      : 0;

  return (
    <section
      aria-label="Progress and recognition"
      className="grid grid-cols-1 gap-3 sm:grid-cols-3"
    >
      <Card className="overflow-hidden border-slate-200/90 bg-gradient-to-br from-slate-50 to-white shadow-sm dark:border-white/10 dark:from-transparent dark:to-transparent dark:bg-white/5 dark:backdrop-blur-md">
        <CardContent className="p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[rgba(var(--color-primary-500-rgb),0.12)] text-primary-600 dark:text-primary-400">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Points & level
              </p>
              <p className="text-2xl font-semibold tabular-nums text-slate-900 dark:text-white sm:text-3xl">
                {pts.total.toLocaleString()}
                <span className="ml-1.5 text-sm font-medium text-slate-500 dark:text-slate-400">
                  pts
                </span>
              </p>
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Level {pts.level}</span>
                  <span>
                    {pts.pointsIntoLevel ?? 0}/{pts.pointsPerLevel ?? 200}
                  </span>
                </div>
                <Progress value={levelProgress} className="h-1.5" />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="overflow-hidden border-slate-200/90 bg-gradient-to-br from-slate-50 to-white shadow-sm dark:border-white/10 dark:from-transparent dark:to-transparent dark:bg-white/5 dark:backdrop-blur-md">
        <CardContent className="p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[rgba(var(--color-primary-500-rgb),0.12)] text-primary-600 dark:text-primary-400">
              <Flame className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Study streak
              </p>
              <p className="text-2xl font-semibold tabular-nums text-slate-900 dark:text-white sm:text-3xl">
                {overview.streak.current}
                <span className="ml-1.5 text-sm font-medium text-slate-500 dark:text-slate-400">
                  {dayWord(overview.streak.current)}
                </span>
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Best: {overview.streak.longest} {dayWord(overview.streak.longest)}
              </p>
              <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                {streakHint(overview.streak)}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="overflow-hidden border-slate-200/90 bg-gradient-to-br from-slate-50 to-white shadow-sm dark:border-white/10 dark:from-transparent dark:to-transparent dark:bg-white/5 dark:backdrop-blur-md">
        <CardContent className="p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400">
              <Award className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Badges
              </p>
              <p className="text-2xl font-semibold tabular-nums text-slate-900 dark:text-white sm:text-3xl">
                {overview.counts.unlocked}
                <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                  {" "}
                  / {overview.counts.total}
                </span>
              </p>
              <Progress value={badgePct} className="h-1.5" />
            </div>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}

export function AchievementsRecentUnlocks({
  overview,
}: {
  overview: AchievementsOverview;
}) {
  if (overview.recent.length === 0) return null;

  return (
    <Card className="overflow-hidden border-slate-200/90 shadow-sm dark:border-white/10 dark:bg-white/5 dark:backdrop-blur-md">
      <CardHeader className="border-b border-slate-100 bg-slate-50/80 pb-3 dark:border-white/10 dark:bg-white/5">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
              <Medal className="h-5 w-5 text-primary-600 dark:text-primary-400" aria-hidden />
              Recent unlocks
            </CardTitle>
            <CardDescription className="mt-0.5 dark:text-slate-400">
              Latest milestones you&apos;ve earned
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div
          className={cn(
            "flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 py-4 pr-7 sm:px-5 sm:py-4",
            "scroll-px-4 sm:scroll-px-5",
            "[-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
            "sm:grid sm:grid-cols-2 sm:overflow-visible md:grid-cols-3 lg:grid-cols-4"
          )}
        >
          {overview.recent.map((r) => (
            <RecentUnlockCard key={r.id} entry={r} />
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

export function AchievementsCatalogSection({
  overview,
  leaderboard,
  live,
}: {
  overview: AchievementsOverview;
  leaderboard: LeaderboardEntry[];
  live: boolean;
}) {
  const [filter, setFilter] = useState<BadgeFilter>("all");
  const [showAllPlaces, setShowAllPlaces] = useState(false);
  const [showAllBadges, setShowAllBadges] = useState(false);
  const [category, setCategory] = useState<string>("ALL");
  const meId = authService.getCurrentUser?.()?.id as string | undefined;

  const rows = rankedRows(leaderboard, overview, meId);
  const mine = meId ? rows.find((r) => r.entry.userId === meId) : undefined;

  // "/achievements#leaderboard" opens before this card exists, so scroll once it does.
  const boardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (window.location.hash !== "#leaderboard") return;
    const frame = requestAnimationFrame(() => boardRef.current?.scrollIntoView({ block: "start" }));
    return () => cancelAnimationFrame(frame);
  }, []);

  const categories = useMemo(() => {
    const set = new Set<string>();
    overview.items.forEach((i) => set.add(i.category));
    return ["ALL", ...Array.from(set).sort()];
  }, [overview.items]);

  const filteredItems = useMemo(() => {
    const matching = overview.items.filter((a) => {
      if (category !== "ALL" && a.category !== category) return false;
      if (filter === "unlocked") return a.unlocked;
      if (filter === "started") return !a.unlocked && a.progress > 0;
      if (filter === "not-started") return !a.unlocked && a.progress <= 0;
      return true;
    });
    return matching.sort(compareBadges);
  }, [overview.items, category, filter]);

  return (
    <section id="achievements" className="scroll-mt-24 space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
          All badges & leaderboard
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          The badges you are closest to come first
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px] lg:gap-8">
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Show badges">
            {BADGE_FILTERS.map(({ value, label }) => (
              <Button
                key={value}
                variant={filter === value ? "default" : "outline"}
                size="sm"
                className="h-8"
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
              >
                {label}
              </Button>
            ))}
          </div>

          <Tabs value={category} onValueChange={setCategory} className="w-full">
            <TabsList className="no-scrollbar flex h-auto w-full flex-wrap justify-start gap-1 bg-slate-100/80 p-1 dark:bg-white/10">
              {categories.map((c) => (
                <TabsTrigger
                  key={c}
                  value={c}
                  className="rounded-md px-3 py-1.5 text-xs data-[state=active]:shadow-sm dark:text-slate-300 dark:data-[state=active]:bg-black dark:data-[state=active]:text-white"
                >
                  {c === "ALL" ? "All categories" : CATEGORY_LABEL[c] ?? c}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {filteredItems.map((a, index) => (
              <AchievementCard
                key={a.id}
                achievement={a}
                className={cn(!showAllBadges && index >= PHONE_BADGES && "hidden sm:flex")}
              />
            ))}
          </div>
          {filteredItems.length > PHONE_BADGES ? (
            <Button
              variant="outline"
              size="sm"
              className="w-full sm:hidden"
              aria-expanded={showAllBadges}
              onClick={() => setShowAllBadges((v) => !v)}
            >
              {showAllBadges ? "Show fewer" : `Show all ${filteredItems.length} badges`}
            </Button>
          ) : null}
          {filteredItems.length === 0 ? (
            <Card className="border-dashed dark:border-white/10 dark:bg-white/5 dark:backdrop-blur-md">
              <CardContent className="flex flex-col items-center gap-2 py-10 text-center text-sm text-muted-foreground dark:text-slate-400">
                <Target className="h-8 w-8 opacity-40" />
                No badges match these filters.
              </CardContent>
            </Card>
          ) : null}
        </div>

        <Card
          ref={boardRef}
          id="leaderboard"
          className="order-first h-fit scroll-mt-24 border-slate-200/90 shadow-sm lg:order-none lg:sticky lg:top-24 dark:border-white/10 dark:bg-white/5 dark:backdrop-blur-md"
        >
          <CardHeader className="space-y-1 pb-3">
            <CardTitle className="flex items-center gap-2 text-base font-semibold dark:text-white">
              <Crown className="h-4 w-4 text-primary-600 dark:text-primary-400" /> Leaderboard
            </CardTitle>
            <CardDescription className="dark:text-slate-400">
              Top learners by total points{live ? ", updated as they study" : ""}
            </CardDescription>
            {mine ? (
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                You are in {ordinal(mine.rank)} place with {mine.entry.total.toLocaleString()} pts
              </p>
            ) : null}
          </CardHeader>
          <CardContent className="space-y-0 divide-y divide-slate-100 px-0 pb-4 dark:divide-white/10">
            {leaderboard.length === 0 ? (
              <p className="px-6 py-8 text-center text-sm text-muted-foreground dark:text-slate-400">
                No rankings yet. Unlock a badge to be the first.
              </p>
            ) : (
              rows.map(({ rank, entry: row }, index) => {
                const isMe = !!meId && row.userId === meId;
                return (
                  <div
                    key={row.id ?? row.userId}
                    className={cn(
                      "flex items-center gap-3 px-4 py-3 transition-colors",
                      isMe && "bg-[rgba(var(--color-primary-500-rgb),0.1)]",
                      !isMe && !showAllPlaces && index >= PHONE_PLACES && "hidden",
                      !isMe && !showAllPlaces && index < DESKTOP_PLACES && "lg:flex"
                    )}
                  >
                    <RankBadge rank={rank} />
                    <div className="min-w-0 flex-1">
                      <UserIdentity
                        user={row.user}
                        fallbackId={row.userId}
                        avatarClassName="size-9"
                        nameClassName="text-sm font-medium text-clip whitespace-normal break-words"
                        subtitle={isMe ? `You · Level ${row.level}` : `Level ${row.level}`}
                        className="min-w-0"
                      />
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                        {row.total.toLocaleString()}
                      </p>
                      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                        pts
                      </p>
                    </div>
                  </div>
                );
              })
            )}
            {rows.length > PHONE_PLACES ? (
              <div className={cn("px-4 pt-3", rows.length <= DESKTOP_PLACES && "lg:hidden")}>
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full"
                  aria-expanded={showAllPlaces}
                  onClick={() => setShowAllPlaces((v) => !v)}
                >
                  {showAllPlaces ? "Show fewer" : `Show top ${leaderboard.length}`}
                </Button>
              </div>
            ) : null}
            {overview.rank === null ? (
              <p className="px-6 pt-4 text-sm text-muted-foreground dark:text-slate-400">
                {overview.points.total > 0
                  ? "Only students are ranked, so your points don't appear here."
                  : "You'll be ranked once you unlock your first badge."}
              </p>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </section>
  );
}

function RecentUnlockCard({
  entry,
}: {
  entry: {
    id: string;
    unlockedAt: string;
    achievement: Achievement | null;
  };
}) {
  const a = entry.achievement;
  const cat = a?.category ?? "STUDY";
  const Icon = CATEGORY_ICON[cat] ?? Trophy;
  const points = a?.points;

  return (
    <div className="min-w-[200px] shrink-0 snap-start py-1 sm:min-w-0 sm:snap-align-none">
      <div className="flex h-full flex-col rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-sm transition-colors hover:border-primary-300/70 dark:border-white/10 dark:bg-white/5 dark:hover:border-primary-700/50">
        <div className="flex gap-3">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[rgba(var(--color-primary-500-rgb),0.12)] text-primary-700 dark:text-primary-300"
            aria-hidden
          >
            <Icon className="h-4 w-4" strokeWidth={2} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold leading-snug text-slate-900 dark:text-white">
              {a?.title ?? "Achievement"}
            </p>
            <p className="mt-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground dark:text-slate-400">
              {CATEGORY_LABEL[cat] ?? cat}
            </p>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-white/10">
          <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground dark:text-slate-400">
            <Clock className="h-3 w-3 shrink-0 opacity-80" aria-hidden />
            {formatUnlockDate(entry.unlockedAt)}
          </span>
          {points != null ? (
            <span className="text-xs font-semibold tabular-nums text-primary-700 dark:text-primary-400">
              +{points} pts
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function RankBadge({ rank }: { rank: number }) {
  const palette =
    rank === 1
      ? "bg-primary-600 text-white shadow-sm dark:bg-primary-500"
      : rank === 2
        ? "bg-primary-300 text-primary-900 dark:bg-primary-400 dark:text-primary-900"
        : rank === 3
          ? "bg-primary-200 text-primary-900 dark:bg-primary-700 dark:text-white"
          : "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300";
  return (
    <div
      className={cn(
        "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold",
        palette
      )}
    >
      {rank}
    </div>
  );
}

function AchievementCard({
  achievement: a,
  className,
}: {
  achievement: AchievementWithProgress;
  className?: string;
}) {
  const pct = Math.round(doneShare(a) * 100);
  const link = a.unlocked ? undefined : METRIC_LINK[a.metric];
  const unlockDate = formatUnlockDate(a.unlockedAt);
  const CatIcon = CATEGORY_ICON[a.category] ?? Trophy;

  return (
    <Card
      className={cn(
        "border-slate-200/90 transition-shadow dark:border-white/10 dark:bg-white/5 dark:backdrop-blur-md",
        a.unlocked ? "shadow-md ring-1 ring-[rgba(var(--color-primary-500-rgb),0.35)]" : "",
        className
      )}
    >
      <CardHeader className="space-y-2 pb-2">
        <div className="flex items-start gap-3">
          <div
            className={cn(
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
              a.unlocked
                ? "bg-[rgba(var(--color-primary-500-rgb),0.12)] text-primary-700 dark:text-primary-300"
                : "bg-slate-100 text-slate-400 dark:bg-white/10 dark:text-slate-500"
            )}
            aria-hidden
          >
            <CatIcon className="h-4 w-4" strokeWidth={2} />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-sm font-semibold leading-snug dark:text-white">
                {a.title}
              </CardTitle>
              <Badge
                variant="outline"
                className="font-normal text-[10px] dark:border-white/10 dark:bg-white/5 dark:text-slate-300"
              >
                {CATEGORY_LABEL[a.category] ?? a.category}
              </Badge>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground dark:text-slate-400">
              {a.description}
            </p>
            {link ? (
              <Link
                href={link.href}
                className="inline-flex items-center gap-1 py-1 text-xs font-medium text-primary-700 hover:underline dark:text-primary-400"
              >
                {link.label}
                <ArrowRight className="h-3 w-3" aria-hidden />
              </Link>
            ) : null}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-2 pt-0">
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted-foreground dark:text-slate-400">
            {a.unlocked ? (
              <span className="inline-flex items-center gap-1 font-medium text-primary-600 dark:text-primary-400">
                <CheckCircle2 className="h-3.5 w-3.5" /> Unlocked
                {unlockDate ? ` ${unlockDate}` : ""}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1">
                <Lock className="h-3 w-3 opacity-50" />
                {a.progress} / {a.threshold}
              </span>
            )}
          </span>
          <span className="inline-flex items-center gap-1 font-semibold text-primary-600 dark:text-primary-400">
            <Star className="h-3.5 w-3.5" /> +{a.points} pts
          </span>
        </div>
        <Progress value={a.unlocked ? 100 : pct} className="h-1.5 bg-slate-100 dark:bg-white/10" />
      </CardContent>
    </Card>
  );
}
