import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import type { MarketingDemoLead, Prisma } from "@prisma/client";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { QuerySampleVisitorsDto, SampleProgressDto } from "./dto/sample-visitors.dto";
import { normalizePhone, scorePercent, visitorStatus } from "./sample-visitor.util";

/** Longer than this on one question is a visitor who walked away. */
const MAX_SECONDS = 3600;
const DAY_MS = 24 * 60 * 60 * 1000;

type ShownQuestion = {
  id: string;
  displayQuestionId: string | null;
  system: string;
  topic: string;
  options: Array<{ label: string; correct: boolean }>;
};

/** What visitors do in the free sample, and the admin's view of it. */
@Injectable()
export class SampleVisitorsService {
  private readonly logger = new Logger(SampleVisitorsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** The questions a visitor was given. Never throws: the sample matters more than the record. */
  async recordStart(leadId: string, questions: ShownQuestion[]): Promise<void> {
    try {
      const now = new Date();
      await this.prisma.marketingDemoAnswer.createMany({
        data: questions.map((q) => ({
          leadId,
          questionId: q.id,
          questionCode: q.displayQuestionId?.slice(0, 64) ?? null,
          systemName: q.system.slice(0, 191) || null,
          topicName: q.topic.slice(0, 255) || null,
          correctLabel: q.options.find((o) => o.correct)?.label ?? null,
        })),
        skipDuplicates: true,
      });
      await this.prisma.marketingDemoLead.updateMany({
        where: { id: leadId, startedAt: null },
        data: { startedAt: now },
      });
      await this.updateTotals(leadId, now);
    } catch (error) {
      this.logger.error(`Sample start of ${leadId} not recorded: ${(error as Error).message}`);
    }
  }

  /**
   * Only the first answer to a question counts, and only questions the visitor was given.
   * Right or wrong is decided here, not by the browser. Safe to send twice.
   */
  async recordProgress(leadId: string, { answers, finished }: SampleProgressDto) {
    const shown = answers.length
      ? await this.prisma.marketingDemoAnswer.findMany({
          where: { leadId, questionId: { in: answers.map((a) => a.questionId) } },
          select: { questionId: true, correctLabel: true },
        })
      : [];
    const rightAnswer = new Map(shown.map((q) => [q.questionId, q.correctLabel]));
    const now = new Date();

    for (const { questionId, selected, seconds } of answers) {
      if (!rightAnswer.has(questionId)) continue;
      await this.prisma.marketingDemoAnswer.updateMany({
        where: { leadId, questionId, selected: null },
        data: {
          selected,
          isCorrect: selected === rightAnswer.get(questionId),
          seconds: Math.round(Math.min(seconds, MAX_SECONDS)),
          answeredAt: now,
        },
      });
    }
    if (finished) {
      await this.prisma.marketingDemoLead.updateMany({
        where: { id: leadId, finishedAt: null, startedAt: { not: null } },
        data: { finishedAt: now },
      });
    }
    await this.updateTotals(leadId, now);
    return { saved: true };
  }

  /** Counted and saved in one statement, so answers arriving together can't undo each other. */
  private async updateTotals(leadId: string, lastActiveAt: Date) {
    await this.prisma.$executeRaw`
      UPDATE marketing_demo_leads
      SET lastActiveAt = ${lastActiveAt},
          questionCount = (SELECT COUNT(*) FROM marketing_demo_answers WHERE leadId = ${leadId}),
          answeredCount = (SELECT COUNT(selected) FROM marketing_demo_answers WHERE leadId = ${leadId}),
          correctCount = (SELECT COALESCE(SUM(isCorrect), 0) FROM marketing_demo_answers WHERE leadId = ${leadId})
      WHERE id = ${leadId}`;
  }

  /** One row per person (by email), newest first, with totals for the same filters. */
  async list(query: QuerySampleVisitorsDto) {
    const { page = 1, limit = 25 } = query;
    const where = this.matches(query);
    const [people, started, finished, answers] = await Promise.all([
      this.prisma.marketingDemoLead.groupBy({
        by: ["email"],
        where,
        _max: { createdAt: true },
        orderBy: [{ _max: { createdAt: "desc" } }, { email: "asc" }],
      }),
      this.countPeople({ AND: [where, { startedAt: { not: null } }] }),
      this.countPeople({ AND: [where, { finishedAt: { not: null } }] }),
      this.prisma.marketingDemoLead.aggregate({ where, _sum: { answeredCount: true, correctCount: true } }),
    ]);

    const emails = people.slice((page - 1) * limit, page * limit).map((p) => p.email);
    const [visits, accounts] = await Promise.all([
      this.prisma.marketingDemoLead.findMany({
        where: { AND: [where, { email: { in: emails } }] },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      }),
      this.accounts(emails),
    ]);

    return {
      data: emails.flatMap((email) => {
        const own = visits.filter((v) => v.email === email);
        if (!own.length) return [];
        // Someone who came back only to fill in the form again still shows what they did before.
        const visit = own.find((v) => v.startedAt) ?? own[0];
        return [
          {
            ...this.summary(visit),
            phone: visit.phone ?? own.find((v) => v.phone)?.phone ?? null,
            visits: own.length,
            lastVisitAt: own[0].createdAt,
            hasAccount: accounts.has(email.toLowerCase()),
          },
        ];
      }),
      totals: {
        visitors: people.length,
        started,
        finished,
        averageScore: scorePercent(answers._sum.correctCount ?? 0, answers._sum.answeredCount ?? 0),
      },
      pagination: { page, limit, total: people.length, totalPages: Math.ceil(people.length / limit) },
    };
  }

  /** One visit in full, with the person's other visits. */
  async detail(id: string) {
    const lead = await this.prisma.marketingDemoLead.findUnique({ where: { id } });
    if (!lead) throw new NotFoundException("Visitor not found");
    const [questions, visits, accounts] = await Promise.all([
      this.prisma.marketingDemoAnswer.findMany({
        where: { leadId: id },
        orderBy: [{ systemName: "asc" }, { topicName: "asc" }, { questionCode: "asc" }],
        select: {
          questionId: true,
          questionCode: true,
          systemName: true,
          topicName: true,
          correctLabel: true,
          selected: true,
          isCorrect: true,
          seconds: true,
        },
      }),
      this.prisma.marketingDemoLead.findMany({
        where: { email: lead.email },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { id: true, pack: true, createdAt: true },
      }),
      this.accounts([lead.email]),
    ]);

    return {
      ...this.summary(lead),
      startedAt: lead.startedAt,
      finishedAt: lead.finishedAt,
      seconds: questions.reduce((sum, q) => sum + (q.seconds ?? 0), 0),
      accountCreatedAt: accounts.get(lead.email.toLowerCase()) ?? null,
      questions,
      visits,
    };
  }

  private summary(lead: MarketingDemoLead) {
    return {
      id: lead.id,
      firstName: lead.firstName,
      lastName: lead.lastName,
      email: lead.email,
      phone: lead.phone,
      graduatingYear: lead.graduatingYear,
      country: lead.country,
      pack: lead.pack,
      createdAt: lead.createdAt,
      status: visitorStatus(lead),
      questionCount: lead.questionCount,
      answeredCount: lead.answeredCount,
      correctCount: lead.correctCount,
      score: scorePercent(lead.correctCount, lead.answeredCount),
    };
  }

  private async countPeople(where: Prisma.MarketingDemoLeadWhereInput): Promise<number> {
    return (await this.prisma.marketingDemoLead.groupBy({ by: ["email"], where })).length;
  }

  /** When each of these people created an account, by lowercase email. */
  private async accounts(emails: string[]): Promise<Map<string, Date>> {
    if (!emails.length) return new Map();
    const users = await this.prisma.user.findMany({
      where: { email: { in: emails } },
      select: { email: true, createdAt: true },
    });
    return new Map(users.map((u) => [u.email.toLowerCase(), u.createdAt]));
  }

  private matches({ pack, days, search }: QuerySampleVisitorsDto): Prisma.MarketingDemoLeadWhereInput {
    const text = search?.trim() ?? "";
    // A number is found however it is spaced. Words must all match, in any field.
    const phone = /^[+\d\s().-]+$/.test(text) ? normalizePhone(text) : null;
    const words = phone ? [phone] : text.split(/\s+/).filter(Boolean);
    return {
      ...(pack ? { pack } : {}),
      ...(days ? { createdAt: { gte: new Date(Date.now() - days * DAY_MS) } } : {}),
      AND: words.map((word) => ({
        OR: [
          { firstName: { contains: word } },
          { lastName: { contains: word } },
          { email: { contains: word } },
          { phone: { contains: word } },
        ],
      })),
    };
  }
}
