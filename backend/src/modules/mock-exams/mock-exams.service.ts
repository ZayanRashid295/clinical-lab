import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../../common/prisma/prisma.service";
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
    return this.prisma.mockExam.findMany({
      where: opts.onlyPublished ? { isPublished: true } : {},
      orderBy: { createdAt: "desc" },
    });
  }

  async findOne(id: string) {
    const exam = await this.prisma.mockExam.findUnique({ where: { id } });
    if (!exam) throw new NotFoundException("Mock exam not found");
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
  async start(userId: string, mockExamId: string, userRoles?: unknown) {
    await this.billingService.assertCanUseQbank(userId, userRoles);

    const exam = await this.findOne(mockExamId);
    if (!exam.isPublished) {
      throw new ForbiddenException("This mock exam is not available");
    }

    // Pull a random pool of questions matching configured filters
    const where: any = { isActive: true };
    const systemIds = (exam.systemIds as string[] | null) ?? [];
    const topicIds = (exam.topicIds as string[] | null) ?? [];
    if (systemIds?.length) where.systemId = { in: systemIds };
    if (topicIds?.length) where.topicId = { in: topicIds };

    const candidates = await this.prisma.question.findMany({
      where,
      select: { id: true },
    });

    if (candidates.length === 0) {
      throw new NotFoundException(
        "No questions available to assemble this mock exam"
      );
    }

    const shuffled = candidates
      .map((q) => ({ q, k: Math.random() }))
      .sort((a, b) => a.k - b.k)
      .map((x) => x.q)
      .slice(0, exam.totalQuestions);

    const paper = await this.prisma.questionPaper.create({
      data: {
        userId,
        name: exam.title,
        description: exam.description ?? `Mock exam: ${exam.title}`,
        type: "mock",
        totalQuestions: shuffled.length,
        timeLimit: exam.durationMinutes,
      },
    });

    await this.prisma.questionPaperQuestion.createMany({
      data: shuffled.map((q, idx) => ({
        questionPaperId: paper.id,
        questionId: q.id,
        order: idx + 1,
      })),
    });

    const attempt = await this.prisma.mockExamAttempt.create({
      data: {
        mockExamId,
        userId,
        questionPaperId: paper.id,
        totalQuestions: shuffled.length,
      },
    });

    return { attempt, questionPaperId: paper.id };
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
    return this.prisma.mockExamAttempt.findMany({
      where: { userId },
      include: { mockExam: true },
      orderBy: { startedAt: "desc" },
      take: 50,
    });
  }
}
