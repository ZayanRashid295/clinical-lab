import { Prisma } from "@prisma/client";
import { ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from "@nestjs/common";
import { PrismaService } from "../../common/prisma/prisma.service";
import { checkAnswer } from "../../common/utils/answer.util";
import {
  buildSelectionWhere,
  loadQuestionStatuses,
  matchesPoolAndMark,
  type QuestionPool,
} from "../../common/utils/question-selection.util";
import { CreateQuestionPaperDto } from "./dto/create-question-paper.dto";
import { UpdateQuestionPaperDto } from "./dto/update-question-paper.dto";
import { CreateQuestionPaperQuestionDto } from "./dto/create-question-paper-question.dto";
import { UpdateQuestionPaperQuestionDto } from "./dto/update-question-paper-question.dto";
import { StartAssessmentDto } from "./dto/start-assessment.dto";
import { SubmitAssessmentDto } from "./dto/submit-assessment.dto";
import { QueryQuestionPaperDto } from "./dto/query-question-paper.dto";
import { QueryQuestionPaperQuestionDto } from "./dto/query-question-paper-question.dto";
import { AchievementsService } from "../achievements/achievements.service";
import { NotificationsService } from "../notifications/notifications.service";
import { buildQuestionPaperAuditSnapshot } from "../../common/utils/question-paper-audit.util";
import { plausibleSeconds } from "../../common/utils/study-time.util";
import { questionPreview } from "../../common/utils/question-preview.util";
import { hideOpenExamRows } from "../../common/utils/hide-answers.util";
import { canSwitchTutorMode, endsOnlyWhenFinished, hidesScore, isPastDeadline, testDeadline, TIMED_TEST_TYPES } from "../../common/utils/test-rules.util";

const isAnswered = (answer?: string | null) => !!answer?.trim();

@Injectable()
export class AssessmentsService {
  constructor(
    private prisma: PrismaService,
    private achievements: AchievementsService,
    private notifications: NotificationsService
  ) {}

  // ========== QUESTION PAPERS ==========
  async findAll(query: QueryQuestionPaperDto) {
    try {
      const {
        search,
        status,
        type,
        userId,
        dateFrom,
        dateTo,
        page = 1,
        limit = 10,
        sortBy = "createdAt",
        sortOrder = "desc",
      } = query;

      // Build where clause
      const where: any = {};

      // Search filter
      if (search) {
        where.OR = [
          { name: { contains: search } },
          { description: { contains: search } },
        ];
      }

      // Status filter
      if (status) {
        where.isActive = status === "ACTIVE";
      }

      // Type filter
      if (type) {
        where.type = type;
      }

      // User ID filter
      if (userId) {
        where.userId = userId;
      }

      // Date range filter
      if (dateFrom || dateTo) {
        where.createdAt = {};
        if (dateFrom) {
          where.createdAt.gte = new Date(dateFrom);
        }
        if (dateTo) {
          where.createdAt.lte = new Date(dateTo);
        }
      }

      // Calculate pagination
      const skip = (page - 1) * limit;

      // Get total count for pagination
      const total = await this.prisma.questionPaper.count({ where });

      // Build orderBy
      const orderBy: any = {};
      orderBy[sortBy] = sortOrder;

      // Get question papers with pagination and sorting
      const questionPapers = await this.prisma.questionPaper.findMany({
        where,
        include: {
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
            },
          },
        },
        skip,
        take: limit,
        orderBy,
      });

      const totalPages = Math.ceil(total / limit);

      const ids = questionPapers.map((p) => p.id);
      const [counts, contents] = await Promise.all([this.countAnswers(ids), this.testContents(ids)]);

      return {
        data: questionPapers.map((paper) => ({
          ...paper,
          _count: { questionPaperQuestions: counts.all.get(paper.id) ?? 0 },
          answeredCount: counts.answered.get(paper.id) ?? 0,
          // An open exam must not give away how many answers are right so far.
          correctCount:
            endsOnlyWhenFinished(paper.type) && !paper.completedAt
              ? null
              : counts.correct.get(paper.id) ?? 0,
          subjects: contents.get(paper.id)?.subjects ?? [],
          systems: contents.get(paper.id)?.systems ?? [],
          endsAt: paper.completedAt ? null : testDeadline(paper),
        })),
        pagination: {
          page,
          limit,
          total,
          totalPages,
        },
      };
    } catch (error) {
      console.error("Error fetching question papers:", error);
      throw error;
    }
  }

  /** Answered and correct questions per test, without loading the questions. */
  private async countAnswers(questionPaperIds: string[]) {
    const countWhere = async (where: Prisma.QuestionPaperQuestionWhereInput) => {
      const rows = await this.prisma.questionPaperQuestion.groupBy({
        by: ["questionPaperId"],
        where: { ...where, questionPaperId: { in: questionPaperIds } },
        _count: { _all: true },
      });
      return new Map(rows.map((r) => [r.questionPaperId, r._count._all]));
    };
    const [all, answered, correct] = await Promise.all([
      countWhere({}),
      // Skipped questions are stored as null or as an empty answer.
      countWhere({ userAnswer: { gt: "" } }),
      countWhere({ isCorrect: true }),
    ]);
    return { all, answered, correct };
  }

  /** Names of the subjects and systems in each test, without loading the questions. */
  private async testContents(questionPaperIds: string[]) {
    const contents = new Map<string, { subjects: string[]; systems: string[] }>();
    if (questionPaperIds.length === 0) return contents;
    const rows = await this.prisma.$queryRaw<
      { paperId: string; subject: string | null; system: string | null }[]
    >`
      SELECT DISTINCT x.questionPaperId AS paperId,
        COALESCE(p.name, sp.name) AS subject, COALESCE(s.name, ts.name) AS \`system\`
      FROM question_paper_questions x
      JOIN questions q ON q.id = x.questionId
      LEFT JOIN products p ON p.id = q.productId
      LEFT JOIN systems s ON s.id = q.systemId
      LEFT JOIN products sp ON sp.id = s.productId
      LEFT JOIN topics t ON t.id = q.topicId
      LEFT JOIN systems ts ON ts.id = t.systemId
      WHERE x.questionPaperId IN (${Prisma.join(questionPaperIds)})
      ORDER BY subject, \`system\``;
    for (const { paperId, subject, system } of rows) {
      const content = contents.get(paperId) ?? { subjects: [], systems: [] };
      if (subject && !content.subjects.includes(subject)) content.subjects.push(subject);
      if (system && !content.systems.includes(system)) content.systems.push(system);
      contents.set(paperId, content);
    }
    return contents;
  }

  /**
   * Right and wrong answers per topic over all finished tests of a student.
   * A practice test also counts as finished once every question is answered.
   */
  async getTopicPerformance(userId: string) {
    const rows = await this.prisma.$queryRaw<
      { topic: string; system: string | null; answered: bigint; correct: unknown }[]
    >`
      SELECT t.name AS topic, s.name AS \`system\`, COUNT(*) AS answered, SUM(x.isCorrect = 1) AS correct
      FROM question_papers p
      JOIN question_paper_questions x ON x.questionPaperId = p.id
      JOIN questions q ON q.id = x.questionId
      JOIN topics t ON t.id = q.topicId
      LEFT JOIN systems s ON s.id = t.systemId
      WHERE p.userId = ${userId} AND p.isActive = 1 AND x.isCorrect IS NOT NULL
        AND (p.completedAt IS NOT NULL OR (
          p.type NOT IN ('exam', 'mock') AND NOT EXISTS (
            SELECT 1 FROM question_paper_questions o
            WHERE o.questionPaperId = p.id AND COALESCE(o.userAnswer, '') = ''
          )
        ))
      GROUP BY t.id, t.name, s.name
      ORDER BY answered DESC, topic`;
    return rows.map((r) => ({
      topic: r.topic,
      system: r.system,
      answered: Number(r.answered),
      correct: Number(r.correct ?? 0),
    }));
  }

  async getUserQuestionPapers(
    userId: string,
    type?: string,
    isActive?: boolean
  ) {
    const where: any = { userId };

    if (type) {
      where.type = type;
    }

    if (isActive !== undefined) {
      where.isActive = isActive;
    }

    return this.withQuestionCount(
      await this.prisma.questionPaper.findMany({ where, orderBy: { createdAt: "desc" } })
    );
  }

  /**
   * Adds the number of questions to each test. Asking Prisma for `_count` in the same query
   * would count the questions of every test of every student first.
   */
  private async withQuestionCount<T extends { id: string }>(papers: T[]) {
    const rows = await this.prisma.questionPaperQuestion.groupBy({
      by: ["questionPaperId"],
      where: { questionPaperId: { in: papers.map((p) => p.id) } },
      _count: { _all: true },
    });
    const counts = new Map(rows.map((r) => [r.questionPaperId, r._count._all]));
    return papers.map((p) => ({ ...p, _count: { questionPaperQuestions: counts.get(p.id) ?? 0 } }));
  }

  async getStats() {
    const total = await this.prisma.questionPaper.count();
    const active = await this.prisma.questionPaper.count({
      where: { isActive: true },
    });
    const inactive = await this.prisma.questionPaper.count({
      where: { isActive: false },
    });

    const byType = await this.prisma.questionPaper.groupBy({
      by: ["type"],
      _count: true,
    });

    return {
      total,
      active,
      inactive,
      byType: byType.reduce(
        (acc, item) => {
          acc[item.type] = item._count;
          return acc;
        },
        {} as Record<string, number>
      ),
    };
  }

  async findOne(id: string) {
    return this.getQuestionPaper(id);
  }

  /** Owner of a question paper, or null if it does not exist (cheap ownership check). */
  async getQuestionPaperOwnerId(id: string): Promise<string | null> {
    const paper = await this.prisma.questionPaper.findUnique({
      where: { id },
      select: { userId: true },
    });
    return paper?.userId ?? null;
  }

  /** Owner of the test a question belongs to, without loading the question. */
  async getPaperQuestionOwnerId(questionPaperQuestionId: string): Promise<string> {
    const row = await this.prisma.questionPaperQuestion.findUnique({
      where: { id: questionPaperQuestionId },
      select: { questionPaper: { select: { userId: true } } },
    });
    if (!row) {
      throw new NotFoundException(`Question paper question with ID ${questionPaperQuestionId} not found`);
    }
    return row.questionPaper.userId;
  }

  async getQuestionPaper(id: string) {
    const questionPaper = await this.prisma.questionPaper.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
          },
        },
        questionPaperQuestions: {
          include: {
            question: {
              include: {
                choices: {
                  orderBy: {
                    order: "asc",
                  },
                },
                system: {
                  select: {
                    id: true,
                    name: true,
                    product: { select: { id: true, name: true } }
                  }
                },
                topic: { select: { id: true, name: true } },
                subtopic: { select: { id: true, name: true } },
              },
            },
          },
          orderBy: {
            order: "asc",
          },
        },
      },
    });

    if (!questionPaper) {
      throw new NotFoundException(`Question paper with ID ${id} not found`);
    }

    // Worked out here so the countdown does not depend on the student's clock.
    const deadline = questionPaper.completedAt
      ? null
      : testDeadline(questionPaper);
    return {
      ...questionPaper,
      _count: { questionPaperQuestions: questionPaper.questionPaperQuestions.length },
      remainingSeconds: deadline
        ? Math.max(0, Math.round((deadline.getTime() - Date.now()) / 1000))
        : null,
    };
  }

  async getQuestionPaperQuestions(id: string) {
    // First check if question paper exists
    const questionPaper = await this.prisma.questionPaper.findUnique({
      where: { id },
    });

    if (!questionPaper) {
      throw new NotFoundException(`Question paper with ID ${id} not found`);
    }

    return this.prisma.questionPaperQuestion.findMany({
      where: {
        questionPaperId: id,
      },
      include: {
        question: {
          include: {
            choices: {
              orderBy: {
                order: "asc",
              },
            },
            system: {
                  select: {
                    id: true,
                    name: true,
                    product: { select: { id: true, name: true } }
                  }
                },
                topic: { select: { id: true, name: true } },
                subtopic: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: {
        order: "asc",
      },
    });
  }

  async create(createQuestionPaperDto: CreateQuestionPaperDto) {
    return this.createQuestionPaper(createQuestionPaperDto);
  }

  async createQuestionPaper(createQuestionPaperDto: CreateQuestionPaperDto) {
    try {
      const { userId, ...paperData } = createQuestionPaperDto;

      const created = await this.prisma.questionPaper.create({
        data: {
          ...paperData,
          user: {
            connect: { id: userId },
          },
        },
      });
      return { ...created, _count: { questionPaperQuestions: 0 } };
    } catch (error) {
      console.error(`[AssessmentsService] Error creating question paper:`, error);
      console.error(`[AssessmentsService] DTO Content:`, JSON.stringify(createQuestionPaperDto, null, 2));
      if ((error as any)?.code === "P2025") {
        throw new UnauthorizedException("Authenticated user not found. Please sign in again.");
      }
      throw error;
    }
  }

  async update(id: string, updateQuestionPaperDto: UpdateQuestionPaperDto) {
    return this.updateQuestionPaper(id, updateQuestionPaperDto);
  }

  async updateQuestionPaper(
    id: string,
    updateQuestionPaperDto: UpdateQuestionPaperDto
  ) {
    const questionPaper = await this.prisma.questionPaper.findUnique({
      where: { id },
    });

    if (!questionPaper) {
      throw new NotFoundException(`Question paper with ID ${id} not found`);
    }

    const data: Prisma.QuestionPaperUncheckedUpdateInput = { ...updateQuestionPaperDto };
    const answeredCount = await this.prisma.questionPaperQuestion.count({
      where: { questionPaperId: id, userAnswer: { gt: "" } },
    });
    if (canSwitchTutorMode(questionPaper, updateQuestionPaperDto.type, answeredCount)) {
      // A practice test's time limit is only informative; an exam's would start a clock.
      data.timeLimit = null;
    } else if (
      TIMED_TEST_TYPES.includes(updateQuestionPaperDto.type ?? "") ||
      TIMED_TEST_TYPES.includes(questionPaper.type)
    ) {
      // The rules a test was started with stay as they are.
      delete data.type;
      delete data.timeLimit;
    }

    const updated = await this.prisma.questionPaper.update({
      where: { id },
      data,
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
          },
        },
      },
    });
    return (await this.withQuestionCount([updated]))[0];
  }

  async remove(id: string) {
    return this.removeQuestionPaper(id);
  }

  async removeQuestionPaper(id: string) {
    const questionPaper = await this.prisma.questionPaper.findUnique({
      where: { id },
    });

    if (!questionPaper) {
      throw new NotFoundException(`Question paper with ID ${id} not found`);
    }

    return this.prisma.questionPaper.update({
      where: { id },
      data: { isActive: false },
    });
  }

  // ========== ASSESSMENT ACTIONS ==========
  async startAssessment(id: string, startAssessmentDto: StartAssessmentDto) {
    const questionPaper = await this.prisma.questionPaper.findUnique({
      where: { id },
    });

    if (!questionPaper) {
      throw new NotFoundException(`Question paper with ID ${id} not found`);
    }

    if (questionPaper.type === "mock" || testDeadline(questionPaper)) {
      throw new ForbiddenException("A timed test can't be restarted. Start a new one instead.");
    }

    // Clearing the answers would let a student redo a test after seeing them.
    const answered = await this.prisma.questionPaperQuestion.count({
      where: { questionPaperId: id, userAnswer: { not: null }, NOT: { userAnswer: "" } },
    });
    if (questionPaper.completedAt || answered > 0) {
      throw new ForbiddenException("This test has already been started. Start a new one instead.");
    }

    return {
      message: "Assessment started successfully",
      questionPaper: {
        id: questionPaper.id,
        name: questionPaper.name,
        description: questionPaper.description,
        type: questionPaper.type,
        timeLimit: questionPaper.timeLimit,
        totalQuestions: questionPaper.totalQuestions,
      },
      startTime: new Date(),
    };
  }

  async submitAssessment(
    id: string,
    submitAssessmentDto: SubmitAssessmentDto,
    userId?: string
  ) {
    const questionPaper = await this.prisma.questionPaper.findUnique({
      where: { id },
    });

    if (!questionPaper) {
      throw new NotFoundException(`Question paper with ID ${id} not found`);
    }

    // Process each answer. A finished test keeps the answers it was finished with.
    const deadline = testDeadline(questionPaper);
    const closed = !!questionPaper.completedAt || isPastDeadline(deadline);
    const answers = closed ? [] : submitAssessmentDto.answers;
    let savedAnswer = false;
    for (const answer of answers) {
      const questionPaperQuestion =
        await this.prisma.questionPaperQuestion.findUnique({
          where: { id: answer.questionPaperQuestionId },
          include: {
            question: {
              include: {
                choices: true,
              },
            },
          },
        });

      if (questionPaperQuestion?.questionPaperId === id) {
        // Update the question paper question with the answer
        await this.prisma.questionPaperQuestion.update({
          where: { id: answer.questionPaperQuestionId },
          data: {
            userAnswer: answer.userAnswer,
            isCorrect: checkAnswer(answer.userAnswer, questionPaperQuestion.question.choices),
            timeSpent:
              answer.timeSpent == null
                ? undefined
                : plausibleSeconds(answer.timeSpent, questionPaper.createdAt),
            markedForReview: answer.markedForReview ?? false,
          },
        });
        savedAnswer ||= isAnswered(answer.userAnswer);
      }
    }

    // Score the whole test, so skipped questions count as wrong.
    const saved = await this.prisma.questionPaperQuestion.findMany({
      where: { questionPaperId: id },
      select: { userAnswer: true, isCorrect: true },
    });
    const totalQuestions = saved.length;
    const answeredQuestions = saved.filter((q) => isAnswered(q.userAnswer)).length;
    const correctAnswers = saved.filter((q) => q.isCorrect === true).length;
    const score =
      totalQuestions > 0 ? (correctAnswers / totalQuestions) * 100 : 0;

    if (totalQuestions > 0) {
      const now = new Date();
      const completedAt =
        questionPaper.completedAt ?? (deadline && deadline < now ? deadline : now);
      if (!questionPaper.completedAt) {
        await this.prisma.questionPaper.update({
          where: { id },
          data: { completedAt },
        });
      }
      if (questionPaper.type === "mock") {
        await this.recordMockExamResult(questionPaper, completedAt, {
          totalQuestions,
          correctAnswers,
          scorePercent: Math.round(score),
        });
      }
    }

    if (userId) {
      await this.recordAnswers(userId, savedAnswer);
    }

    return {
      message: "Assessment submitted successfully",
      results: {
        totalQuestions,
        answeredQuestions,
        correctAnswers,
        incorrectAnswers: answeredQuestions - correctAnswers,
        score: Math.round(score * 100) / 100, // Round to 2 decimal places
        percentage: Math.round(score),
      },
      submittedAt: new Date(),
    };
  }

  /** Copies the result of a finished mock exam to the attempt shown in "My history". */
  private async recordMockExamResult(
    paper: { id: string; userId: string; createdAt: Date; timeLimit: number | null },
    completedAt: Date,
    result: { totalQuestions: number; correctAnswers: number; scorePercent: number }
  ) {
    const { count } = await this.prisma.mockExamAttempt.updateMany({
      where: { questionPaperId: paper.id, status: "IN_PROGRESS" },
      data: {
        status: "COMPLETED",
        completedAt,
        ...result,
        timeSpentSeconds: Math.min(
          Math.max(0, Math.round((completedAt.getTime() - paper.createdAt.getTime()) / 1000)),
          (paper.timeLimit ?? Infinity) * 60
        ),
      },
    });
    if (count === 0) return;

    void this.notifications.emit({
      userId: paper.userId,
      type: "MOCK_EXAM_RESULT",
      title: "Mock exam completed",
      message: `You scored ${result.scorePercent}% (${result.correctAnswers}/${result.totalQuestions}).`,
      data: { questionPaperId: paper.id },
    });
    void this.achievements.refreshProgress(paper.userId, ["MOCK_EXAMS_COMPLETED"]);
  }

  /** Updates the badges for tests. Only a new answer extends the streak, not an empty or ended test. */
  private async recordAnswers(userId: string, answered: boolean) {
    if (answered) await this.achievements.recordActivity(userId, "QUESTIONS_ANSWERED", 0);
    else await this.achievements.refreshProgress(userId, ["QUESTIONS_ANSWERED"]);
    await this.achievements.refreshProgress(userId, [
      "CORRECT_ANSWERS",
      "TESTS_COMPLETED",
      "STUDY_MINUTES",
    ]);
  }

  /** Finishes the user's timed tests whose time ran out while they were away. */
  async finishOverdueTests(userId: string) {
    const papers = await this.prisma.questionPaper.findMany({
      where: {
        userId,
        isActive: true,
        type: { in: TIMED_TEST_TYPES },
        timeLimit: { not: null },
        completedAt: null,
        questionPaperQuestions: { some: {} },
      },
      select: { id: true, type: true, timeLimit: true, createdAt: true },
    });
    for (const paper of papers) {
      if (!isPastDeadline(testDeadline(paper))) continue;
      await this.submitAssessment(paper.id, { userId, answers: [] }, userId);
    }
  }

  /** Brings the user's mock exam history up to date. */
  async finishOverdueMockExams(userId: string) {
    const attempts = await this.prisma.mockExamAttempt.findMany({
      where: { userId, status: "IN_PROGRESS", questionPaperId: { not: null } },
      select: { questionPaperId: true },
    });
    if (attempts.length === 0) return;
    const papers = await this.prisma.questionPaper.findMany({
      where: { userId, isActive: true, id: { in: attempts.map((a) => a.questionPaperId!) } },
      select: { id: true, type: true, timeLimit: true, createdAt: true, completedAt: true },
    });
    for (const paper of papers) {
      if (!paper.completedAt && !isPastDeadline(testDeadline(paper))) continue;
      await this.submitAssessment(paper.id, { userId, answers: [] }, userId);
    }
  }

  /** Compact audit snapshot for activity logs and admin review. */
  async getQuestionPaperAuditSnapshot(questionPaperId: string) {
    return buildQuestionPaperAuditSnapshot(this.prisma, questionPaperId);
  }

  async getAssessmentResults(id: string) {
    let questionPaper = await this.prisma.questionPaper.findUnique({
      where: { id },
    });

    if (!questionPaper) {
      throw new NotFoundException(`Question paper with ID ${id} not found`);
    }

    // Time ran out while the student was away: score what was saved.
    if (!questionPaper.completedAt && isPastDeadline(testDeadline(questionPaper))) {
      await this.submitAssessment(id, { userId: questionPaper.userId, answers: [] }, questionPaper.userId);
      questionPaper = await this.prisma.questionPaper.findUniqueOrThrow({ where: { id } });
    }

    const paperInfo = {
      id: questionPaper.id,
      name: questionPaper.name,
      description: questionPaper.description,
      type: questionPaper.type,
      timeLimit: questionPaper.timeLimit,
      completedAt: questionPaper.completedAt,
      createdAt: questionPaper.createdAt,
    };
    // An open exam has no results yet, and must not give away its answers.
    if (hidesScore(questionPaper)) {
      return { questionPaper: paperInfo, results: null, questions: [] };
    }

    const questionPaperQuestions =
      await this.prisma.questionPaperQuestion.findMany({
        where: {
          questionPaperId: id,
        },
        include: {
          question: {
            select: {
              id: true,
              question: true,
              category: { select: { id: true, name: true } },
              product: {
                select: {
                  id: true,
                  name: true,
                  category: { select: { id: true, name: true } },
                },
              },
              system: {
                select: {
                  id: true,
                  name: true,
                  product: {
                    select: {
                      id: true,
                      name: true,
                      category: { select: { id: true, name: true } },
                    },
                  },
                },
              },
              topic: {
                select: {
                  id: true,
                  name: true,
                  system: { select: { id: true, name: true } },
                },
              },
              subtopic: { select: { id: true, name: true } },
            },
          },
        },
        orderBy: {
          order: "asc",
        },
      });

    const totalQuestions = questionPaperQuestions.length;
    const answeredQuestions = questionPaperQuestions.filter((q) => isAnswered(q.userAnswer)).length;
    const correctAnswers = questionPaperQuestions.filter(
      (q) => q.isCorrect === true
    ).length;
    const incorrectAnswers = questionPaperQuestions.filter(
      (q) => q.isCorrect === false
    ).length;
    const unansweredQuestions = totalQuestions - answeredQuestions;

    const score =
      totalQuestions > 0 ? (correctAnswers / totalQuestions) * 100 : 0;

    return {
      questionPaper: paperInfo,
      results: {
        totalQuestions,
        answeredQuestions,
        unansweredQuestions,
        correctAnswers,
        incorrectAnswers,
        score: Math.round(score * 100) / 100,
        percentage: Math.round(score),
      },
      questions: questionPaperQuestions.map((qpq) => ({
        id: qpq.id,
        order: qpq.order,
        question: { ...qpq.question, question: questionPreview(qpq.question.question) },
        userAnswer: qpq.userAnswer,
        isCorrect: qpq.isCorrect,
        timeSpent: qpq.timeSpent,
        markedForReview: qpq.markedForReview,
      })),
    };
  }

  // ========== QUESTION PAPER QUESTIONS ==========
  async findAllQuestionPaperQuestions(
    query: QueryQuestionPaperQuestionDto,
    ownerUserId?: string
  ) {
    try {
      const {
        questionPaperId,
        questionId,
        hasAnswer,
        isCorrect,
        dateFrom,
        dateTo,
        page = 1,
        limit = 10,
        sortBy = "order",
        sortOrder = "asc",
      } = query;

      // Build where clause
      const where: any = {};

      // Non-staff callers only ever see questions from their own tests.
      if (ownerUserId) {
        where.questionPaper = { userId: ownerUserId };
      }

      // Question paper ID filter
      if (questionPaperId) {
        where.questionPaperId = questionPaperId;
      }

      // Question ID filter
      if (questionId) {
        where.questionId = questionId;
      }

      // Has answer filter
      if (hasAnswer !== undefined) {
        if (hasAnswer) {
          where.userAnswer = { not: null };
        } else {
          where.userAnswer = null;
        }
      }

      // Correctness filter
      if (isCorrect !== undefined) {
        where.isCorrect = isCorrect;
        // The filter alone would tell which answers in an open exam are right.
        if (ownerUserId) {
          where.questionPaper = {
            ...where.questionPaper,
            OR: [{ completedAt: { not: null } }, { type: { notIn: ["exam", "mock"] } }],
          };
        }
      }

      // Date range filter
      if (dateFrom || dateTo) {
        where.createdAt = {};
        if (dateFrom) {
          where.createdAt.gte = new Date(dateFrom);
        }
        if (dateTo) {
          where.createdAt.lte = new Date(dateTo);
        }
      }

      // Calculate pagination
      const skip = (page - 1) * limit;

      // Get total count for pagination
      const total = await this.prisma.questionPaperQuestion.count({ where });

      // Build orderBy
      const orderBy: any = {};
      orderBy[sortBy] = sortOrder;

      // Get question paper questions with pagination and sorting
      const questionPaperQuestions =
        await this.prisma.questionPaperQuestion.findMany({
          where,
          include: {
            questionPaper: {
              select: {
                id: true,
                name: true,
                type: true,
              },
            },
            question: {
              include: {
                choices: {
                  orderBy: {
                    order: "asc",
                  },
                },
                category: { select: { id: true, name: true } },
                product: {
                  select: {
                    id: true,
                    name: true,
                    category: { select: { id: true, name: true } },
                  },
                },
                system: {
                  select: {
                    id: true,
                    name: true,
                    product: {
                      select: {
                        id: true,
                        name: true,
                        category: { select: { id: true, name: true } },
                      },
                    },
                  },
                },
                topic: {
                  select: {
                    id: true,
                    name: true,
                    system: { select: { id: true, name: true } },
                  },
                },
                subtopic: { select: { id: true, name: true } },
              },
            },
          },
          skip,
          take: limit,
          orderBy,
        });

      const totalPages = Math.ceil(total / limit);

      return {
        data: questionPaperQuestions,
        pagination: {
          page,
          limit,
          total,
          totalPages,
        },
      };
    } catch (error) {
      console.error("Error fetching question paper questions:", error);
      throw error;
    }
  }

  async getQuestionPaperQuestionStats() {
    // One pass over the answers instead of five.
    const groups = await this.prisma.questionPaperQuestion.groupBy({
      by: ["isCorrect"],
      _count: { _all: true, userAnswer: true },
    });
    const sum = (pick: (g: (typeof groups)[number]) => number) => groups.reduce((n, g) => n + pick(g), 0);
    const total = sum((g) => g._count._all);
    const answered = sum((g) => g._count.userAnswer);
    const unanswered = total - answered;
    const correct = sum((g) => (g.isCorrect === true ? g._count._all : 0));
    const incorrect = sum((g) => (g.isCorrect === false ? g._count._all : 0));

    return {
      total,
      answered,
      unanswered,
      correct,
      incorrect,
    };
  }

  async findOneQuestionPaperQuestion(id: string) {
    const questionPaperQuestion =
      await this.prisma.questionPaperQuestion.findUnique({
        where: { id },
        include: {
          questionPaper: {
            select: {
              id: true,
              name: true,
              type: true,
              userId: true,
            },
          },
          question: {
            include: {
              choices: {
                orderBy: {
                  order: "asc",
                },
              },
              system: {
                  select: {
                    id: true,
                    name: true,
                    product: { select: { id: true, name: true } }
                  }
                },
                topic: { select: { id: true, name: true } },
                subtopic: { select: { id: true, name: true } },
            },
          },
        },
      });

    if (!questionPaperQuestion) {
      throw new NotFoundException(
        `Question paper question with ID ${id} not found`
      );
    }

    return questionPaperQuestion;
  }

  /** For students: rows of an exam that is still open come without answers and results. */
  hideOpenExamAnswers<T extends { questionPaperId: string }>(rows: T[]): Promise<T[]> {
    return hideOpenExamRows(this.prisma, rows);
  }

  /** The questions of a finished test are part of its score. */
  private assertTakesQuestions(paper: { type: string; timeLimit: number | null; createdAt: Date; completedAt: Date | null }) {
    if (paper.completedAt || isPastDeadline(testDeadline(paper))) {
      throw new ForbiddenException("This test is finished, so its questions can't be changed.");
    }
  }

  async createQuestionPaperQuestion(
    createQuestionPaperQuestionDto: CreateQuestionPaperQuestionDto
  ) {
    // First check if question paper exists
    const questionPaper = await this.prisma.questionPaper.findUnique({
      where: { id: createQuestionPaperQuestionDto.questionPaperId },
    });

    if (!questionPaper) {
      throw new NotFoundException(
        `Question paper with ID ${createQuestionPaperQuestionDto.questionPaperId} not found`
      );
    }
    this.assertTakesQuestions(questionPaper);

    // Check if question exists
    const question = await this.prisma.question.findUnique({
      where: { id: createQuestionPaperQuestionDto.questionId },
    });

    if (!question) {
      throw new NotFoundException(
        `Question with ID ${createQuestionPaperQuestionDto.questionId} not found`
      );
    }

    // Check if question already exists in this paper
    const existing = await this.prisma.questionPaperQuestion.findUnique({
      where: {
        questionPaperId_questionId: {
          questionPaperId: createQuestionPaperQuestionDto.questionPaperId,
          questionId: createQuestionPaperQuestionDto.questionId,
        },
      },
    });

    if (existing) {
      throw new NotFoundException(
        "This question is already in the question paper"
      );
    }

    // Get the maximum order value for this question paper
    const maxOrder = await this.prisma.questionPaperQuestion.findFirst({
      where: {
        questionPaperId: createQuestionPaperQuestionDto.questionPaperId,
      },
      orderBy: {
        order: "desc",
      },
      select: {
        order: true,
      },
    });

    const order =
      createQuestionPaperQuestionDto.order ??
      (maxOrder ? maxOrder.order + 1 : 0);

    return this.prisma.questionPaperQuestion.create({
      data: {
        questionPaperId: createQuestionPaperQuestionDto.questionPaperId,
        questionId: createQuestionPaperQuestionDto.questionId,
        order,
        markedForReview: createQuestionPaperQuestionDto.markedForReview ?? false,
      },
      include: {
        questionPaper: {
          select: {
            id: true,
            name: true,
            type: true,
          },
        },
        question: {
          include: {
            choices: {
              orderBy: {
                order: "asc",
              },
            },
            system: {
                  select: {
                    id: true,
                    name: true,
                    product: { select: { id: true, name: true } }
                  }
                },
                topic: { select: { id: true, name: true } },
                subtopic: { select: { id: true, name: true } },
          },
        },
      },
    });
  }

  async addQuestionToPaper(
    questionPaperId: string,
    createQuestionPaperQuestionDto: CreateQuestionPaperQuestionDto
  ) {
    // First check if question paper exists
    const questionPaper = await this.prisma.questionPaper.findUnique({
      where: { id: questionPaperId },
    });

    if (!questionPaper) {
      throw new NotFoundException(
        `Question paper with ID ${questionPaperId} not found`
      );
    }
    this.assertTakesQuestions(questionPaper);

    // Check if question exists
    const question = await this.prisma.question.findUnique({
      where: { id: createQuestionPaperQuestionDto.questionId },
    });

    if (!question) {
      throw new NotFoundException(
        `Question with ID ${createQuestionPaperQuestionDto.questionId} not found`
      );
    }

    return this.prisma.questionPaperQuestion.create({
      data: {
        questionPaperId,
        questionId: createQuestionPaperQuestionDto.questionId,
        order: createQuestionPaperQuestionDto.order || 0,
      },
      include: {
        question: {
          include: {
            choices: true,
            system: true,
          },
        },
      },
    });
  }

  async updateQuestionPaperQuestion(
    id: string,
    updateQuestionPaperQuestionDto: UpdateQuestionPaperQuestionDto
  ) {
    return this.updateQuestionPaperQuestionById(
      id,
      updateQuestionPaperQuestionDto
    );
  }

  async updateQuestionPaperQuestionById(
    questionPaperQuestionId: string,
    updateQuestionPaperQuestionDto: UpdateQuestionPaperQuestionDto
  ) {
    const questionPaperQuestion =
      await this.prisma.questionPaperQuestion.findUnique({
        where: { id: questionPaperQuestionId },
        include: {
          questionPaper: {
            select: {
              userId: true,
              completedAt: true,
              type: true,
              timeLimit: true,
              createdAt: true,
            },
          },
          question: { select: { choices: true } },
        },
      });

    if (!questionPaperQuestion) {
      throw new NotFoundException(
        `Question paper question with ID ${questionPaperQuestionId} not found`
      );
    }

    // Ensure markedForReview is explicitly updated when provided (including false)
    // This ensures that unmarking a question (setting to false) properly updates the database
    const updateData: any = { ...updateQuestionPaperQuestionDto };
    if (updateQuestionPaperQuestionDto.markedForReview !== undefined) {
      updateData.markedForReview = updateQuestionPaperQuestionDto.markedForReview;
    }
    // The result comes from the question itself, never from the browser.
    delete updateData.isCorrect;
    if (updateData.userAnswer !== undefined) {
      updateData.isCorrect = checkAnswer(updateData.userAnswer, questionPaperQuestion.question.choices);
    }
    const paper = questionPaperQuestion.questionPaper;
    if (updateData.timeSpent != null) {
      updateData.timeSpent = plausibleSeconds(updateData.timeSpent, paper.createdAt);
    }
    // A finished test keeps its answers and score; marking for review still works.
    if (paper.completedAt || isPastDeadline(testDeadline(paper))) {
      delete updateData.userAnswer;
      delete updateData.isCorrect;
      delete updateData.timeSpent;
    }

    const updated = await this.prisma.questionPaperQuestion.update({
      where: { id: questionPaperQuestionId },
      data: updateData,
      include: {
        question: {
          include: {
            choices: true,
            system: true,
          },
        },
      },
    });

    const ownerId = questionPaperQuestion.questionPaper.userId;
    if (ownerId && updateData.userAnswer !== undefined) {
      void this.recordAnswers(ownerId, isAnswered(updateData.userAnswer));
    }

    return updated;
  }

  async removeQuestionPaperQuestion(id: string) {
    return this.removeQuestionFromPaper(id);
  }

  async removeQuestionFromPaper(questionPaperQuestionId: string) {
    const questionPaperQuestion =
      await this.prisma.questionPaperQuestion.findUnique({
        where: { id: questionPaperQuestionId },
      });

    if (!questionPaperQuestion) {
      throw new NotFoundException(
        `Question paper question with ID ${questionPaperQuestionId} not found`
      );
    }

    return this.prisma.questionPaperQuestion.delete({
      where: { id: questionPaperQuestionId },
    });
  }

  async getUserQuestionPoolStats(
    userId: string,
    filters?: {
      tagIds?: string[];
      systemIds?: string[];
      topicIds?: string[];
      subtopicIds?: string[];
      marked?: boolean;
    }
  ) {
    // Same selection rules as the questions a generated test is made from
    const questionWhere: Prisma.QuestionWhereInput = {
      isActive: true,
      AND: [
        await buildSelectionWhere(this.prisma, {
          systemIds: filters?.systemIds,
          topicIds: filters?.topicIds,
          subtopicIds: filters?.subtopicIds,
        }),
      ],
    };

    // Fetch full question data for tag filtering
    const allFilteredQuestions = await this.prisma.question.findMany({
      where: questionWhere,
      select: {
        id: true,
        systemId: true,
        tags: true,
      },
    });

    // Apply tag filtering if needed
    let filteredQuestionIds: string[];
    if (filters?.tagIds && filters.tagIds.length > 0) {
      filteredQuestionIds = allFilteredQuestions
        .filter((question) => {
          // Check direct systemId
          if (question.systemId && filters.tagIds!.includes(question.systemId)) {
            return true;
          }

          // Check tags JSON field for systemIds
          if (question.tags && Array.isArray(question.tags)) {
            for (const tag of question.tags) {
              if (typeof tag === "string" && tag.startsWith("__systemIds:")) {
                try {
                  const tagIdsJson = tag.replace("__systemIds:", "");
                  const questionTagIds = JSON.parse(tagIdsJson);
                  if (Array.isArray(questionTagIds)) {
                    // Check if any of the question's tags match any selected tag
                    if (questionTagIds.some((qTagId) => filters.tagIds!.includes(qTagId))) {
                      return true;
                    }
                  }
                } catch (e) {
                  // Ignore parse errors
                }
              }
            }
          }

          return false;
        })
        .map((q) => q.id);
    } else {
      filteredQuestionIds = allFilteredQuestions.map((q) => q.id);
    }

    // Same rules as when a test is generated, so the counts match what can be picked.
    const statuses = await loadQuestionStatuses(this.prisma, userId);
    const count = (pool?: QuestionPool, marked = filters?.marked) =>
      filteredQuestionIds.filter((id) => matchesPoolAndMark(statuses.get(id), pool, marked)).length;

    const unused = count("unused");
    const incorrect = count("incorrect");
    const omitted = count("omitted");
    const correct = count("correct");
    return {
      unused,
      incorrect,
      marked: filters?.marked === false ? 0 : count(undefined, true),
      omitted,
      correct,
      total: unused + incorrect + omitted + correct,
    };
  }
}
