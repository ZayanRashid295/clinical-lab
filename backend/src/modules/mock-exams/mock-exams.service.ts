import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { MockExam, Prisma } from "@prisma/client";
import { PrismaService } from "../../common/prisma/prisma.service";
import { buildSelectionWhere, inCategory } from "../../common/utils/question-selection.util";
import { mockExamSize } from "../../common/utils/mock-exam-size.util";
import { isOpenExam, testDeadline } from "../../common/utils/test-rules.util";
import { NotificationsService } from "../notifications/notifications.service";
import { AssessmentsService } from "../assessments/assessments.service";
import { BillingSubscriptionsService } from "../billing/subscriptions/billing-subscriptions.service";
import {
  CreateMockExamDto,
  SubmitMockExamDto,
  UpdateMockExamDto,
} from "./dto/mock-exam.dto";

@Injectable()
export class MockExamsService {
  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService,
    private assessments: AssessmentsService,
    private billingService: BillingSubscriptionsService
  ) {}

  // ---------- catalog ----------
  async create(dto: CreateMockExamDto, createdById?: string) {
    const exam = await this.prisma.mockExam.create({
      data: {
        ...dto,
        systemIds: (dto.systemIds as Prisma.InputJsonValue) ?? undefined,
        topicIds: (dto.topicIds as Prisma.InputJsonValue) ?? undefined,
        createdById: createdById ?? null,
      } as any,
    });

    if (exam.isPublished) {
      void this.notifications
        .emitToRoles(
          ["STUDENT"],
          {
            type: "MOCK_EXAM_PUBLISHED",
            title: "New mock exam available",
            message: `"${exam.title}" — ${exam.totalQuestions} questions, ${exam.durationMinutes} min.`,
            data: { mockExamId: exam.id },
          },
          createdById
        )
        .catch(() => undefined);
    }

    return exam;
  }

  async list(opts: { onlyPublished?: boolean } = {}) {
    const exams = await this.prisma.mockExam.findMany({
      where: opts.onlyPublished ? { isPublished: true } : {},
      orderBy: { createdAt: "desc" },
    });
    return Promise.all(
      exams.map(async (exam) => {
        const available = await this.prisma.question.count({ where: await this.questionsWhere(exam) });
        const { questions, minutes } = mockExamSize(exam, available);
        return { ...exam, actualQuestions: questions, actualMinutes: minutes };
      })
    );
  }

  /** The questions an exam can draw from. */
  private async questionsWhere(exam: MockExam): Promise<Prisma.QuestionWhereInput> {
    return {
      isActive: true,
      AND: [
        await buildSelectionWhere(this.prisma, {
          systemIds: (exam.systemIds as string[] | null) ?? [],
          topicIds: (exam.topicIds as string[] | null) ?? [],
        }),
        exam.categoryId ? inCategory(exam.categoryId) : {},
      ],
    };
  }

  async findOne(id: string, opts: { onlyPublished?: boolean } = {}) {
    const exam = await this.prisma.mockExam.findUnique({ where: { id } });
    if (!exam || (opts.onlyPublished && !exam.isPublished)) throw new NotFoundException("Mock exam not found");
    return exam;
  }

  async update(id: string, dto: UpdateMockExamDto) {
    const before = await this.prisma.mockExam.findUnique({ where: { id } });
    const exam = await this.prisma.mockExam.update({
      where: { id },
      data: {
        ...dto,
        systemIds:
          dto.systemIds !== undefined
            ? (dto.systemIds as Prisma.InputJsonValue)
            : undefined,
        topicIds:
          dto.topicIds !== undefined
            ? (dto.topicIds as Prisma.InputJsonValue)
            : undefined,
      } as any,
    });

    // If the exam just transitioned from draft to published, broadcast
    if (before && !before.isPublished && exam.isPublished) {
      void this.notifications
        .emitToRoles(["STUDENT"], {
          type: "MOCK_EXAM_PUBLISHED",
          title: "New mock exam available",
          message: `"${exam.title}" — ${exam.totalQuestions} questions, ${exam.durationMinutes} min.`,
          data: { mockExamId: exam.id },
        })
        .catch(() => undefined);
    }

    return exam;
  }

  async remove(id: string) {
    await this.prisma.mockExam.delete({ where: { id } });
    return { message: "Mock exam deleted" };
  }

  // ---------- attempts ----------
  /** Starts the exam, or returns the attempt that is still open. Only one exam can be open. */
  async start(userId: string, mockExamId: string, userRoles?: unknown) {
    await this.billingService.assertCanUseQbank(userId, userRoles);

    const exam = await this.findOne(mockExamId);
    if (!exam.isPublished) {
      throw new ForbiddenException("This mock exam is not available");
    }

    await this.assessments.finishOverdueMockExams(userId);

    // Pull a random pool of questions matching configured filters
    const candidates = await this.prisma.question.findMany({
      where: await this.questionsWhere(exam),
      select: { id: true },
    });

    if (candidates.length === 0) {
      throw new NotFoundException(
        "No questions available to assemble this mock exam"
      );
    }

    const size = mockExamSize(exam, candidates.length);
    const shuffled = candidates
      .map((q) => ({ q, k: Math.random() }))
      .sort((a, b) => a.k - b.k)
      .map((x) => x.q)
      .slice(0, size.questions);

    return this.prisma.$transaction(async (tx) => {
      // Two starts at the same moment wait for each other here.
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;
      const open = await this.findOpenAttempt(tx, userId);
      if (open) {
        if (open.mockExamId === mockExamId) {
          return { attempt: open, questionPaperId: open.questionPaperId! };
        }
        throw new ConflictException("You have another mock exam open. Finish it before you start a new one.");
      }

      const paper = await tx.questionPaper.create({
        data: {
          userId,
          name: exam.title,
          description: exam.description ?? `Mock exam: ${exam.title}`,
          type: "mock",
          totalQuestions: shuffled.length,
          timeLimit: size.minutes,
        },
      });
      await tx.questionPaperQuestion.createMany({
        data: shuffled.map((q, idx) => ({
          questionPaperId: paper.id,
          questionId: q.id,
          order: idx + 1,
        })),
      });
      const attempt = await tx.mockExamAttempt.create({
        data: {
          mockExamId,
          userId,
          questionPaperId: paper.id,
          totalQuestions: shuffled.length,
        },
      });
      return { attempt, questionPaperId: paper.id };
    });
  }

  private async findOpenAttempt(tx: Prisma.TransactionClient, userId: string) {
    const attempts = await tx.mockExamAttempt.findMany({
      where: { userId, status: "IN_PROGRESS", questionPaperId: { not: null } },
      orderBy: { startedAt: "desc" },
    });
    if (attempts.length === 0) return undefined;
    const papers = await tx.questionPaper.findMany({
      where: { userId, id: { in: attempts.map((a) => a.questionPaperId!) } },
    });
    const openIds = new Set(papers.filter(isOpenExam).map((p) => p.id));
    return attempts.find((a) => openIds.has(a.questionPaperId!));
  }

  async submit(
    userId: string,
    attemptId: string,
    dto: SubmitMockExamDto
  ) {
    const attempt = await this.prisma.mockExamAttempt.findUnique({
      where: { id: attemptId },
    });
    if (!attempt) throw new NotFoundException("Attempt not found");
    if (attempt.userId !== userId) throw new ForbiddenException("Not yours");
    if (attempt.status !== "IN_PROGRESS") {
      throw new ForbiddenException("Attempt already completed");
    }

    if (!attempt.questionPaperId) {
      throw new NotFoundException("This attempt has no questions");
    }

    // Saves only answers that belong to this exam, scores it and records the result.
    await this.assessments.submitAssessment(
      attempt.questionPaperId,
      { userId, answers: dto.answers },
      userId
    );
    return this.prisma.mockExamAttempt.findUnique({ where: { id: attemptId } });
  }

  async listMyAttempts(userId: string) {
    await this.assessments.finishOverdueMockExams(userId);
    // An exam deleted in Previous Tests is gone here too.
    const deleted = await this.prisma.questionPaper.findMany({
      where: { userId, type: "mock", isActive: false },
      select: { id: true },
    });
    const attempts = await this.prisma.mockExamAttempt.findMany({
      where: {
        userId,
        OR: [{ questionPaperId: null }, { questionPaperId: { notIn: deleted.map((p) => p.id) } }],
      },
      include: { mockExam: true },
      orderBy: { startedAt: "desc" },
      take: 50,
    });
    const papers = await this.prisma.questionPaper.findMany({
      where: { id: { in: attempts.flatMap((a) => a.questionPaperId ?? []) } },
      select: {
        id: true,
        type: true,
        timeLimit: true,
        createdAt: true,
      },
    });
    const answered = await this.prisma.questionPaperQuestion.groupBy({
      by: ["questionPaperId"],
      where: { questionPaperId: { in: papers.map((p) => p.id) }, userAnswer: { gt: "" } },
      _count: { _all: true },
    });
    const answeredByPaper = new Map(answered.map((row) => [row.questionPaperId, row._count._all]));
    const paperById = new Map(papers.map((p) => [p.id, p]));
    return attempts.map((attempt) => {
      const paper = attempt.questionPaperId ? paperById.get(attempt.questionPaperId) : undefined;
      return {
        ...attempt,
        answeredQuestions: paper ? answeredByPaper.get(paper.id) ?? 0 : null,
        endsAt: attempt.status === "IN_PROGRESS" && paper ? testDeadline(paper) : null,
      };
    });
  }
}
