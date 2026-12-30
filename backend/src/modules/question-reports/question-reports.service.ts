import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma, QuestionReport, QuestionReportStatus } from "@prisma/client";
import { PrismaService } from "../../common/prisma/prisma.service";
import { questionPreview } from "../../common/utils/question-preview.util";
import { NotificationsService } from "../notifications/notifications.service";
import { AchievementsService } from "../achievements/achievements.service";
import {
  CreateQuestionReportDto,
  QueryQuestionReportsDto,
  UpdateQuestionReportDto,
} from "./dto/question-report.dto";

const PERSON = { id: true, firstName: true, lastName: true, avatar: true } as const;
const DONE: QuestionReportStatus[] = ["REJECTED", "RESOLVED"];
const NUMBER_TAG = "__questionId:";

const NEWS: Record<QuestionReportStatus, string> = {
  OPEN: "Your question report was reopened",
  TRIAGED: "Your question report is being reviewed",
  ACCEPTED: "Your question report was accepted",
  REJECTED: "Your question report was declined",
  RESOLVED: "Your question report was resolved",
};

@Injectable()
export class QuestionReportsService {
  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService,
    private achievements: AchievementsService
  ) {}

  async create(userId: string, dto: CreateQuestionReportDto, isStaff: boolean) {
    const { questionId, reason } = dto;
    // Students can report what they have had in a test; anything else doesn't exist for them.
    const question = await this.prisma.question.findFirst({
      where: {
        id: questionId,
        ...(!isStaff && { questionPaperQuestions: { some: { questionPaper: { userId } } } }),
      },
      select: { question: true },
    });
    if (!question) throw new NotFoundException("Question not found");

    const pending = await this.prisma.questionReport.findFirst({
      where: { questionId, reporterId: userId, status: { notIn: DONE } },
      select: { id: true },
    });
    if (pending) {
      throw new ConflictException("You have already reported this question. You can follow it under My Reports.");
    }

    const report = await this.prisma.questionReport.create({
      data: { reporterId: userId, questionId, reason, details: dto.details || null },
    });

    // Only those who can answer reports are told.
    void this.notifications
      .emitToRoles(
        ["SUPERADMIN", "ADMIN"],
        {
          type: "QUESTION_REPORT_CREATED",
          title: `New question report: ${reason.replace("_", " ").toLowerCase()}`,
          message: (report.details ?? questionPreview(question.question)).slice(0, 160),
          data: { reportId: report.id, questionId },
        },
        userId
      )
      .catch(() => undefined);

    void this.achievements
      .recordActivity(userId, "QUESTION_REPORTS_SUBMITTED", 0)
      .catch(() => undefined);

    return report;
  }

  /** Reports that need work first, the newest on top; finished ones at the end. */
  async list(userId: string, query: QueryQuestionReportsDto, isStaff: boolean) {
    const own: Prisma.QuestionReportWhereInput = isStaff ? {} : { reporterId: userId };
    const { search } = query;
    const reports = await this.prisma.questionReport.findMany({
      where: {
        ...own,
        status: query.status,
        ...(search && {
          OR: [
            { details: { contains: search } },
            { resolution: { contains: search } },
            { questionId: { in: await this.reportedQuestions(own, search) } },
            ...(isStaff
              ? [
                  { reporter: { firstName: { contains: search } } },
                  { reporter: { lastName: { contains: search } } },
                  { reporter: { email: { contains: search } } },
                ]
              : []),
          ],
        }),
      },
      orderBy: [
        { resolvedAt: { sort: "desc", nulls: "first" } },
        { createdAt: "desc" },
        { id: "asc" },
      ],
      skip: query.skip,
      take: query.take ?? 100,
      include: { reporter: { select: PERSON } },
    });
    return this.withQuestions(reports);
  }

  /** Reported questions whose text contains `search`. */
  private async reportedQuestions(where: Prisma.QuestionReportWhereInput, search: string): Promise<string[]> {
    const reported = await this.prisma.questionReport.findMany({
      where,
      distinct: ["questionId"],
      select: { questionId: true },
    });
    const questions = await this.prisma.question.findMany({
      where: {
        id: { in: reported.map((r) => r.questionId) },
        OR: [
          { question: { contains: search } },
          { tags: { array_contains: `${NUMBER_TAG}${search.trim()}` } },
        ],
      },
      select: { id: true },
    });
    return questions.map((q) => q.id);
  }

  /** Adds the start of the question and its number; null when it was deleted. */
  private async withQuestions<T extends QuestionReport>(reports: T[]) {
    const questions = await this.prisma.question.findMany({
      where: { id: { in: [...new Set(reports.map((r) => r.questionId))] } },
      select: { id: true, question: true, tags: true },
    });
    // The title is left out: it often names the answer.
    const byId = new Map(
      questions.map((q) => {
        const tags: unknown[] = Array.isArray(q.tags) ? q.tags : [];
        const tag = tags.find((t): t is string => typeof t === "string" && t.startsWith(NUMBER_TAG));
        return [q.id, { text: questionPreview(q.question), number: tag?.slice(NUMBER_TAG.length).trim() || null }];
      })
    );
    return reports.map((r) => ({ ...r, question: byId.get(r.questionId) ?? null }));
  }

  async counts(userId: string, isStaff: boolean): Promise<Record<string, number>> {
    const rows = await this.prisma.questionReport.groupBy({
      by: ["status"],
      where: isStaff ? {} : { reporterId: userId },
      _count: { _all: true },
    });
    return Object.fromEntries(rows.map((row) => [row.status, row._count._all]));
  }

  async findOne(userId: string, id: string, isStaff: boolean) {
    const report = await this.prisma.questionReport.findUnique({
      where: { id },
      include: { reporter: { select: PERSON } },
    });
    if (!report) throw new NotFoundException("Report not found");
    if (!isStaff && report.reporterId !== userId) {
      throw new ForbiddenException("You can only view your own reports");
    }
    return (await this.withQuestions([report]))[0];
  }

  async update(staffId: string, id: string, dto: UpdateQuestionReportDto) {
    const existing = await this.prisma.questionReport.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Report not found");

    const status = dto.status ?? existing.status;
    const note = dto.resolution === undefined ? existing.resolution : dto.resolution || null;
    const moved = status !== existing.status;
    const noted = note !== existing.resolution;

    const updated = await this.prisma.questionReport.update({
      where: { id },
      data: {
        resolution: note,
        ...(moved && { status, resolvedAt: DONE.includes(status) ? new Date() : null }),
        ...((moved || noted) && { resolverId: staffId }),
      },
      include: { reporter: { select: PERSON } },
    });
    const [report] = await this.withQuestions([updated]);

    if ((moved || (noted && note)) && existing.reporterId !== staffId) {
      void this.notifications
        .emit({
          userId: existing.reporterId,
          type: "QUESTION_REPORT_UPDATE",
          title: moved ? NEWS[status] : "New answer to your question report",
          message: ((noted && note) || report.question?.text || "Open My Reports to see it.").slice(0, 160),
          data: { reportId: id, questionId: existing.questionId },
        })
        .catch(() => undefined);
    }

    return report;
  }
}
