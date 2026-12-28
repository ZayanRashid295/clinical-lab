import { Injectable, Logger } from "@nestjs/common";
import { summarizeTests } from "./student-tests.util";
import { AssessmentsService } from "../assessments/assessments.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import { StudyTaskStatus } from "@prisma/client";

@Injectable()
export class StudentStatsService {
  private readonly logger = new Logger(StudentStatsService.name);

  constructor(
    private prisma: PrismaService,
    private assessments: AssessmentsService
  ) {}

  /** Aggregated student dashboard stats. Always returns numbers (never null). */
  async getDashboard(userId: string) {
    // Tests whose time ran out while the student was away count as finished.
    await this.assessments
      .finishOverdueTests(userId)
      .catch((e) => this.logger.error(`Overdue tests of ${userId} were not finished: ${e?.message}`));

    const [totalQuestions, papers, seenQuestions, bookmarks, activePlan] = await Promise.all([
      this.prisma.question.count({ where: { isActive: true } }),
      this.prisma.questionPaper.findMany({
        // Deleted tests are only marked inactive.
        where: { userId, isActive: true },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          name: true,
          type: true,
          timeLimit: true,
          totalQuestions: true,
          completedAt: true,
          updatedAt: true,
          createdAt: true,
          questionPaperQuestions: {
            select: { userAnswer: true, isCorrect: true, updatedAt: true },
          },
        },
      }),
      // Each question counts once, however many tests it was answered in.
      this.prisma.questionPaperQuestion.groupBy({
        by: ["questionId"],
        where: {
          questionPaper: { userId },
          userAnswer: { gt: "" },
          question: { isActive: true },
        },
      }),
      this.prisma.bookmark.count({ where: { userId } }),
      // Same choice as the Study Planner: the active plan, else the latest one.
      this.prisma.studyPlan.findFirst({
        where: { userId },
        orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
      }),
    ]);

    const tests = summarizeTests(papers);

    let planProgress = {
      total: 0,
      completed: 0,
      overdue: 0,
      incomplete: 0,
      percent: 0,
      daysRemaining: 0,
    };
    if (activePlan) {
      const now = new Date();
      const [total, completed, overdue] = await Promise.all([
        this.prisma.studyTask.count({ where: { studyPlanId: activePlan.id } }),
        this.prisma.studyTask.count({
          where: {
            studyPlanId: activePlan.id,
            status: StudyTaskStatus.COMPLETED,
          },
        }),
        this.prisma.studyTask.count({
          where: {
            studyPlanId: activePlan.id,
            status: { not: StudyTaskStatus.COMPLETED },
            scheduledFor: { lt: now },
          },
        }),
      ]);
      const incomplete = Math.max(total - completed - overdue, 0);
      planProgress = {
        total,
        completed,
        overdue,
        incomplete,
        percent:
          total === 0 ? 0 : Math.round((completed / total) * 10000) / 100,
        daysRemaining: Math.max(
          Math.ceil(
            (activePlan.endDate.getTime() - now.getTime()) /
              (1000 * 60 * 60 * 24)
          ),
          0
        ),
      };
    }

    const percentOf = (part: number, whole: number) =>
      whole === 0 ? 0 : Math.round((part / whole) * 10000) / 100;

    return {
      // Skipped questions of a finished test count as wrong, as on the Performance page.
      questionScore: {
        correct: tests.correct,
        attempted: tests.questions,
        percent: percentOf(tests.correct, tests.questions),
      },
      qbankUsage: {
        used: seenQuestions.length,
        total: totalQuestions,
        percent: percentOf(seenQuestions.length, totalQuestions),
      },
      tests: {
        total: tests.total,
        completed: tests.completed,
        percent: percentOf(tests.completed, tests.total),
        lastTest: tests.lastTest,
        inProgress: tests.inProgress,
      },
      bookmarks,
      plan: { active: activePlan, progress: planProgress },
    };
  }
}
