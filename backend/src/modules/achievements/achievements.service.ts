import { Injectable, NotFoundException } from "@nestjs/common";
import { AchievementMetric, Prisma } from "@prisma/client";
import { TIMED_TEST_TYPES, endsOnlyWhenFinished } from "../../common/utils/test-rules.util";
import { PrismaService } from "../../common/prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import { RealtimeBus } from "../realtime/realtime.bus";
import { daysSinceActive, streakToday, studyDay } from "./streak.util";
import { levelFor, onLeaderboard, POINTS_PER_LEVEL } from "./leaderboard.util";
import {
  CreateAchievementDto,
  UpdateAchievementDto,
} from "./dto/achievement.dto";

/** Most seconds one question adds to the study time; after that the student walked away. */
const MAX_SECONDS_PER_QUESTION = 600;
const LEADERBOARD_MS = 10_000;

@Injectable()
export class AchievementsService {
  private readonly leaderboards = new Map<
    number,
    { rows: ReturnType<AchievementsService["loadLeaderboard"]>; until: number }
  >();

  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService,
    private realtime: RealtimeBus
  ) {}

  // -------- catalog (admin) --------
  async createAchievement(dto: CreateAchievementDto) {
    return this.prisma.achievement.create({ data: dto as any });
  }

  async listAchievements() {
    return this.prisma.achievement.findMany({
      where: { isActive: true },
      orderBy: [{ category: "asc" }, { threshold: "asc" }],
    });
  }

  async updateAchievement(id: string, dto: UpdateAchievementDto) {
    return this.prisma.achievement.update({
      where: { id },
      data: dto as any,
    });
  }

  async removeAchievement(id: string) {
    await this.prisma.achievement.delete({ where: { id } });
    return { message: "Achievement deleted" };
  }

  // -------- user view --------
  async getUserOverview(userId: string) {
    /**
     * Many flows (e.g. tutor mode) persist answers via PATCH only and never call
     * POST …/submit — so `recordActivity` may never run. Reconcile progress from
     * live DB totals before returning the catalog so badges/points catch up.
     */
    const metricTotals = await this.reconcileAchievementsFromMetricTotals(userId);
    await this.reconcileStreakFromActivity(userId);

    const [pointsRow, streak, achievements, progressRows, awards] = await Promise.all([
      this.prisma.userPoints.upsert({
        where: { userId },
        create: { userId },
        update: {},
      }),
      this.prisma.userStreak.upsert({
        where: { userId },
        create: { userId },
        update: {},
      }),
      this.prisma.achievement.findMany({ where: { isActive: true } }),
      this.prisma.userAchievement.findMany({ where: { userId } }),
      this.prisma.pointsLedger.findMany({
        where: { userId, source: "ACHIEVEMENT" },
        orderBy: { createdAt: "asc" },
        select: { createdAt: true, meta: true },
      }),
    ]);

    // Older rows keep the day progress started, so the first award gives the unlock date.
    const awardedAt = new Map<string, Date>();
    for (const award of awards) {
      const id = (award.meta as { achievementId?: string } | null)?.achievementId;
      if (id && !awardedAt.has(id)) awardedAt.set(id, award.createdAt);
    }
    const unlockedRows = progressRows
      .map((u) => ({ ...u, unlockedAt: awardedAt.get(u.achievementId) ?? u.unlockedAt }))
      .sort((a, b) => b.unlockedAt.getTime() - a.unlockedAt.getTime());

    const derivedLevel = levelFor(pointsRow.total);
    if (derivedLevel !== pointsRow.level) {
      await this.prisma.userPoints.update({
        where: { userId },
        data: { level: derivedLevel },
      });
    }

    const total = pointsRow.total;
    const level = derivedLevel;
    const pointsIntoLevel = total % POINTS_PER_LEVEL;
    const progressToNextLevel = Math.round(
      (pointsIntoLevel / POINTS_PER_LEVEL) * 100
    );
    const nextLevelTotalPoints = level * POINTS_PER_LEVEL;

    const currentStreak = streakToday(streak);
    const unlockedMap = new Map(
      unlockedRows.map((u) => [u.achievementId, u])
    );

    const items = achievements.map((a) => {
      const u = unlockedMap.get(a.id);
      const done = u ? u.progress >= a.threshold : false;
      return {
        ...a,
        unlocked: done,
        unlockedAt: done ? u?.unlockedAt ?? null : null,
        // Locked badges show today's total, which can be lower than the best one so far.
        progress: done
          ? a.threshold
          : Math.min(
              a.threshold,
              a.metric === "STREAK_DAYS"
                ? currentStreak
                : metricTotals.get(a.metric) ?? u?.progress ?? 0
            ),
      };
    });

    const recent = unlockedRows
      .filter((u) => {
        const a = achievements.find((x) => x.id === u.achievementId);
        return a && u.progress >= a.threshold;
      })
      .slice(0, 8)
      .map((u) => {
        const a = achievements.find((x) => x.id === u.achievementId);
        return {
          id: u.id,
          unlockedAt: u.unlockedAt,
          achievement: a ?? null,
        };
      });

    const unlockedCount = items.filter((i) => i.unlocked).length;

    return {
      points: {
        total,
        level,
        pointsIntoLevel,
        pointsPerLevel: POINTS_PER_LEVEL,
        progressToNextLevel,
        nextLevelTotalPoints,
      },
      streak: {
        current: currentStreak,
        longest: streak.longestStreak,
        lastActiveDate: streak.lastActiveDate,
        studiedToday: daysSinceActive(streak.lastActiveDate) === 0,
      },
      counts: {
        unlocked: unlockedCount,
        total: achievements.length,
      },
      rank: await this.getRank(pointsRow),
      items,
      recent,
    };
  }

  // -------- engine --------
  /**
   * Record activity (e.g. question answered). Updates streak when relevant,
   * evaluates achievements for that metric, and after streak changes evaluates
   * streak-based badges.
   */
  /** Backfill `user_achievements` + awards from current metric totals (amount 0). */
  private async reconcileAchievementsFromMetricTotals(userId: string) {
    const totals = new Map<AchievementMetric, number>();
    const [achievements, existing] = await Promise.all([
      this.prisma.achievement.findMany({ where: { isActive: true } }),
      this.prisma.userAchievement.findMany({ where: { userId } }),
    ]);
    const metrics = [...new Set(achievements.map((a) => a.metric))];
    const logFailure = (metric: AchievementMetric) => (e: unknown) =>
      console.error(`reconcile metric ${metric}:`, (e as Error)?.message);
    // Counting is the slow part, so all totals are counted at the same time.
    await Promise.all(
      metrics.map((metric) =>
        this.metricTotal(userId, metric).then((total) => totals.set(metric, total), logFailure(metric))
      )
    );
    for (const [metric, total] of totals) {
      const ofMetric = achievements.filter((a) => a.metric === metric);
      await this.saveAchievements(userId, ofMetric, existing, total).catch(logFailure(metric));
    }
    return totals;
  }

  /**
   * If a user already did things (answered questions etc.) before some flows were
   * wired to call `recordActivity`, their `user_streaks` row may still be empty:
   * start it from their latest activity. After that only `recordActivity` extends it,
   * because these dates also change without studying (e.g. marking an old question).
   */
  private async reconcileStreakFromActivity(userId: string) {
    const existing = await this.prisma.userStreak.upsert({
      where: { userId },
      create: { userId },
      update: {},
    });

    if (existing.lastActiveDate || existing.currentStreak > 0) return;

    const latest = await this.getLatestActivityDate(userId);
    if (!latest) return;
    const latestDay = studyDay(latest);
    await this.prisma.userStreak.updateMany({
      where: { userId, lastActiveDate: null },
      data: { currentStreak: 1, longestStreak: 1, lastActiveDate: latestDay },
    });
    await this.refreshStreakAchievements(userId);
  }

  private async getLatestActivityDate(userId: string): Promise<Date | null> {
    const [
      qpq,
      discussion,
      reply,
      aiMsg,
      medprep,
      task,
      groupPost,
      report,
      feedback,
    ] = await Promise.all([
      this.prisma.questionPaperQuestion.findFirst({
        where: { questionPaper: { userId }, userAnswer: { gt: "" } },
        orderBy: { updatedAt: "desc" },
        select: { updatedAt: true },
      }),
      this.prisma.discussion.findFirst({
        where: { authorId: userId },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      }),
      this.prisma.discussionReply.findFirst({
        where: { authorId: userId },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      }),
      this.prisma.aiTutorMessage.findFirst({
        where: { role: "USER", conversation: { userId } },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      }),
      this.prisma.medprepConversation.findFirst({
        where: { userId },
        orderBy: { updatedAt: "desc" },
        select: { updatedAt: true },
      }),
      this.prisma.studyTask.findFirst({
        where: { userId, status: "COMPLETED" },
        orderBy: { completedAt: "desc" },
        select: { completedAt: true },
      }),
      this.prisma.studyGroupPost.findFirst({
        where: { authorId: userId },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      }),
      this.prisma.questionReport.findFirst({
        where: { reporterId: userId },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      }),
      this.prisma.feedbackTicket.findFirst({
        where: { userId },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      }),
    ]);

    const dates = [
      qpq?.updatedAt ?? null,
      discussion?.createdAt ?? null,
      reply?.createdAt ?? null,
      aiMsg?.createdAt ?? null,
      medprep?.updatedAt ?? null,
      task?.completedAt ?? null,
      groupPost?.createdAt ?? null,
      report?.createdAt ?? null,
      feedback?.createdAt ?? null,
    ].filter((d): d is Date => d instanceof Date);

    if (dates.length === 0) return null;
    return new Date(Math.max(...dates.map((d) => d.getTime())));
  }

  async recordActivity(
    userId: string,
    metric: AchievementMetric,
    _amount = 1
  ): Promise<{ unlocked: string[]; pointsAwarded: number }> {
    if (!userId) return { unlocked: [], pointsAwarded: 0 };
    try {
      if (metric !== "STREAK_DAYS") {
        await this.touchStreak(userId);
      }
      const { unlocked, pointsAwarded } = await this.progressAchievements(userId, metric);
      return { unlocked, pointsAwarded };
    } catch (e) {
      console.error("recordActivity failed:", (e as Error)?.message);
      return { unlocked: [], pointsAwarded: 0 };
    }
  }

  /** Updates badges without extending the streak, e.g. when a test ends by itself. */
  async refreshProgress(userId: string, metrics: AchievementMetric[]) {
    for (const metric of metrics) {
      try {
        await this.progressAchievements(userId, metric);
      } catch (e) {
        console.error("refreshProgress failed:", (e as Error)?.message);
      }
    }
  }

  private async progressAchievements(
    userId: string,
    metric: AchievementMetric
  ): Promise<{ unlocked: string[]; pointsAwarded: number; total: number }> {
    const achievements = await this.prisma.achievement.findMany({
      where: { metric, isActive: true },
    });
    if (achievements.length === 0) {
      return { unlocked: [], pointsAwarded: 0, total: 0 };
    }

    const existing = await this.prisma.userAchievement.findMany({
      where: {
        userId,
        achievementId: { in: achievements.map((a) => a.id) },
      },
    });
    // Always derive totals from DB state so PATCH-only flows and submits never double-count.
    const total = await this.metricTotal(userId, metric);
    return { ...(await this.saveAchievements(userId, achievements, existing, total)), total };
  }

  /** Stores new progress towards these achievements and rewards the ones that are reached. */
  private async saveAchievements(
    userId: string,
    achievements: { id: string; code: string; title: string; points: number; threshold: number }[],
    existing: { achievementId: string; progress: number }[],
    total: number
  ): Promise<{ unlocked: string[]; pointsAwarded: number }> {
    const existingMap = new Map(existing.map((e) => [e.achievementId, e]));
    const unlocked: string[] = [];
    let pointsAwarded = 0;

    for (const a of achievements) {
      const prev = existingMap.get(a.id);
      if (prev && prev.progress >= a.threshold) continue;

      const progress = Math.min(total, a.threshold);
      if (progress <= (prev?.progress ?? 0)) continue;

      const saved = await this.saveProgress(userId, a.id, progress, progress >= a.threshold);
      if (saved && progress >= a.threshold) {
        pointsAwarded += await this.grantAchievementRewards(userId, a);
        unlocked.push(a.id);
      }
    }

    return { unlocked, pointsAwarded };
  }

  /**
   * Raises the stored progress. Several activities can be recorded at the same moment, so
   * the database decides: only one of them gets `true` for the same step.
   */
  private async saveProgress(
    userId: string,
    achievementId: string,
    progress: number,
    unlocks: boolean
  ): Promise<boolean> {
    // Raw SQL: updateMany looks the row up first, so several callers would see it change.
    const unlockedAt = unlocks ? new Date() : null;
    const raise = () => this.prisma.$executeRaw`
      UPDATE user_achievements
      SET progress = ${progress}, unlockedAt = COALESCE(${unlockedAt}, unlockedAt)
      WHERE userId = ${userId} AND achievementId = ${achievementId} AND progress < ${progress}`;
    if ((await raise()) > 0) return true;
    const created = await this.prisma.userAchievement.createMany({
      data: [{ userId, achievementId, progress }],
      skipDuplicates: true,
    });
    if (created.count > 0) return true;
    // A row with less progress may have been created in between.
    return (await raise()) > 0;
  }

  /** Points + notifications for a newly completed achievement row. */
  private async grantAchievementRewards(
    userId: string,
    a: { id: string; code: string; title: string; points: number }
  ): Promise<number> {
    await this.awardPoints(
      userId,
      a.points,
      `Achievement unlocked: ${a.title}`,
      "ACHIEVEMENT",
      { achievementId: a.id, code: a.code }
    );
    await this.notifications.emit({
      userId,
      type: "ACHIEVEMENT_UNLOCKED",
      title: "Achievement unlocked",
      message: `${a.title} (+${a.points} pts)`,
      data: { achievementId: a.id, code: a.code },
    });
    this.realtime.emitToUser(userId, "achievements:updated", {
      achievementId: a.id,
      code: a.code,
      at: new Date().toISOString(),
    });
    return a.points;
  }

  private async metricTotal(
    userId: string,
    metric: AchievementMetric
  ): Promise<number> {
    switch (metric) {
      case "QUESTIONS_ANSWERED":
        return this.prisma.questionPaperQuestion.count({
          where: {
            userAnswer: { gt: "" },
            questionPaper: { userId },
          },
        });
      case "CORRECT_ANSWERS":
        return this.prisma.questionPaperQuestion.count({
          where: {
            isCorrect: true,
            questionPaper: {
              userId,
              // An open exam must not give away how many answers are right so far.
              OR: [
                { completedAt: { not: null } },
                { type: { notIn: TIMED_TEST_TYPES.filter(endsOnlyWhenFinished) } },
              ],
            },
          },
        });
      case "TESTS_COMPLETED":
        return this.countFullyAnsweredQuestionPapers(userId);
      case "STREAK_DAYS": {
        const s = await this.prisma.userStreak.findUnique({
          where: { userId },
        });
        return s?.currentStreak ?? 0;
      }
      case "STUDY_MINUTES": {
        // Mock exams are included: their questions are saved like those of any other test.
        const [sessionAgg, testSeconds] = await Promise.all([
          this.prisma.studySession.aggregate({
            where: { userId },
            _sum: { durationSeconds: true },
          }),
          this.secondsInTests(userId),
        ]);
        const sec = (sessionAgg._sum.durationSeconds ?? 0) + testSeconds;
        return Math.floor(sec / 60);
      }
      case "DISCUSSION_POSTS": {
        const [threads, replies] = await Promise.all([
          this.prisma.discussion.count({ where: { authorId: userId } }),
          this.prisma.discussionReply.count({ where: { authorId: userId } }),
        ]);
        return threads + replies;
      }
      case "AI_TUTOR_MESSAGES":
        return this.prisma.aiTutorMessage.count({
          where: { role: "USER", conversation: { userId } },
        });
      case "STUDY_TASKS_COMPLETED":
        return this.prisma.studyTask.count({
          where: { userId, status: "COMPLETED" },
        });
      case "STUDY_GROUP_POSTS":
        return this.prisma.studyGroupPost.count({
          where: { authorId: userId },
        });
      case "MEDPREP_CONVERSATIONS":
        return this.prisma.medprepConversation.count({ where: { userId } });
      case "QUESTION_REPORTS_SUBMITTED":
        return this.prisma.questionReport.count({
          where: { reporterId: userId },
        });
      case "FEEDBACK_TICKETS_SUBMITTED":
        return this.prisma.feedbackTicket.count({ where: { userId } });
      case "MOCK_EXAMS_COMPLETED":
        return this.countAnsweredMockExams(userId);
      case "STUDY_GROUPS_JOINED":
        return this.prisma.studyGroupMember.count({ where: { userId } });
      default:
        return 0;
    }
  }

  /**
   * Seconds spent on questions. The browser reports them, so a question counts for a limited
   * time and a test for no longer than it was open.
   */
  private async secondsInTests(userId: string): Promise<number> {
    const now = new Date();
    const rows = await this.prisma.$queryRaw<{ seconds: unknown }[]>`
      SELECT SUM(LEAST(t.spent, GREATEST(0, TIMESTAMPDIFF(SECOND, t.createdAt, t.endedAt)))) AS seconds
      FROM (
        SELECT p.createdAt, COALESCE(p.completedAt, ${now}) AS endedAt,
               SUM(GREATEST(0, LEAST(q.timeSpent, ${MAX_SECONDS_PER_QUESTION}))) AS spent
        FROM question_papers p
        JOIN question_paper_questions q ON q.questionPaperId = p.id
        WHERE p.userId = ${userId} AND q.timeSpent IS NOT NULL
        GROUP BY p.id, p.createdAt, p.completedAt
      ) t`;
    return Number(rows[0]?.seconds ?? 0);
  }

  /** Finished mock exams with at least one answer; leaving an exam until time runs out isn't enough. */
  private async countAnsweredMockExams(userId: string): Promise<number> {
    const attempts = await this.prisma.mockExamAttempt.findMany({
      where: { userId, status: "COMPLETED", questionPaperId: { not: null } },
      select: { questionPaperId: true },
    });
    return this.prisma.questionPaper.count({
      where: {
        id: { in: attempts.map((a) => a.questionPaperId!) },
        questionPaperQuestions: { some: { userAnswer: { gt: "" } } },
      },
    });
  }

  /** Question papers answered in full, or finished by the student with at least one answer. */
  private async countFullyAnsweredQuestionPapers(userId: string): Promise<number> {
    const papers = await this.prisma.questionPaper.findMany({
      where: { userId },
      select: {
        type: true,
        completedAt: true,
        questionPaperQuestions: {
          select: { userAnswer: true },
        },
      },
    });
    let n = 0;
    for (const p of papers) {
      const qs = p.questionPaperQuestions;
      if (qs.length === 0) continue;
      const answered = qs.filter(
        (q) =>
          q.userAnswer != null && String(q.userAnswer).trim().length > 0
      ).length;
      const inFull = !endsOnlyWhenFinished(p.type) && answered === qs.length;
      if (inFull || (p.completedAt && answered > 0)) n++;
    }
    return n;
  }

  private async touchStreak(userId: string) {
    const today = studyDay();

    const existing = await this.prisma.userStreak.findUnique({
      where: { userId },
    });
    if (!existing) {
      const created = await this.prisma.userStreak.createMany({
        data: [{ userId, currentStreak: 1, longestStreak: 1, lastActiveDate: today }],
        skipDuplicates: true,
      });
      if (created.count === 0) return;
      await this.refreshStreakAchievements(userId);
      return;
    }
    const diffDays = daysSinceActive(existing.lastActiveDate);

    if (diffDays === 0) return;

    let next = existing.currentStreak;
    if (diffDays === 1) next = existing.currentStreak + 1;
    else next = 1;

    // Only the first activity of the day counts, also when several arrive together.
    const touched = await this.prisma.$executeRaw`
      UPDATE user_streaks
      SET currentStreak = ${next}, longestStreak = GREATEST(longestStreak, ${next}),
          lastActiveDate = ${today}, updatedAt = ${new Date()}
      WHERE userId = ${userId} AND (lastActiveDate IS NULL OR lastActiveDate < ${today})`;
    if (touched === 0) return;

    if (next % 7 === 0) {
      await this.notifications.emit({
        userId,
        type: "STREAK_MILESTONE",
        title: `${next}-day streak`,
        message: `You've studied ${next} days in a row. Keep it going.`,
        data: { streak: next },
      });
    }

    await this.refreshStreakAchievements(userId);
  }

  private async refreshStreakAchievements(userId: string) {
    await this.progressAchievements(userId, "STREAK_DAYS");
  }

  private async awardPoints(
    userId: string,
    amount: number,
    reason: string,
    source: string,
    meta?: Record<string, any>
  ) {
    if (amount <= 0) return;
    // Not an upsert: two first awards at the same moment would make one of them fail.
    await this.prisma.userPoints.createMany({ data: [{ userId }], skipDuplicates: true });
    const updated = await this.prisma.userPoints.update({
      where: { userId },
      data: { total: { increment: amount } },
    });

    const newLevel = levelFor(updated.total);
    if (newLevel !== updated.level) {
      await this.prisma.userPoints.update({
        where: { userId },
        data: { level: newLevel },
      });
    }

    await this.prisma.pointsLedger.create({
      data: {
        userId,
        amount,
        reason,
        source,
        meta: (meta as Prisma.InputJsonValue) ?? undefined,
      },
    });

    this.leaderboards.clear();
    await this.publishLeaderboardSnapshot();
  }

  async publishLeaderboardSnapshot(limit = 25) {
    const rows = await this.getLeaderboard(limit);
    this.realtime.emitToLaunch("leaderboard:update", {
      entries: rows,
      generatedAt: new Date().toISOString(),
    });
  }

  /** The user's place on the leaderboard; null when not ranked. */
  async getMyRank(userId: string) {
    const row = await this.prisma.userPoints.findUnique({ where: { userId } });
    return { rank: row ? await this.getRank(row) : null };
  }

  /** Place on the leaderboard; equal points share a place. Null when not ranked. */
  private async getRank({ id, total }: { id: string; total: number }) {
    const ranked = await this.prisma.userPoints.count({ where: { id, ...onLeaderboard } });
    if (ranked === 0) return null;
    const ahead = await this.prisma.userPoints.count({
      where: { ...onLeaderboard, total: { gt: total } },
    });
    return ahead + 1;
  }

  /** The same for every student, so it is worked out at most once in ten seconds. */
  async getLeaderboard(limit = 10) {
    const known = this.leaderboards.get(limit);
    if (known && known.until > Date.now()) return known.rows;
    const rows = this.loadLeaderboard(limit);
    this.leaderboards.set(limit, { rows, until: Date.now() + LEADERBOARD_MS });
    rows.catch(() => this.leaderboards.delete(limit));
    return rows;
  }

  private async loadLeaderboard(limit: number) {
    const rows = await this.prisma.userPoints.findMany({
      where: onLeaderboard,
      orderBy: [{ total: "desc" }, { createdAt: "asc" }, { id: "asc" }],
      take: limit,
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            avatar: true,
          },
        },
      },
    });
    return rows.map((row) => ({ ...row, level: levelFor(row.total) }));
  }

  async findUnlockedById(id: string) {
    const a = await this.prisma.achievement.findUnique({ where: { id } });
    if (!a) throw new NotFoundException("Achievement not found");
    return a;
  }
}
