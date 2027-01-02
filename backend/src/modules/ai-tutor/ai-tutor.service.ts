import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../../common/prisma/prisma.service";
import { BillingSubscriptionsService } from "../billing/subscriptions/billing-subscriptions.service";
import { AchievementsService } from "../achievements/achievements.service";
import { Prisma } from "@prisma/client";
import {
  CreateConversationDto,
  SendMessageDto,
  UpdateConversationDto,
} from "./dto/ai-tutor.dto";
import { TutorBrainService } from "./tutor-brain.service";

/** More chats than anyone scrolls through; the page can search them. */
const MAX_LISTED = 500;
const CHAT_GONE = "This chat no longer exists. It may have been deleted on another device.";

/** Cut between characters, never through an emoji. */
const titleOf = (content: string) => [...content.replace(/\s+/g, " ").trim()].slice(0, 60).join("");

@Injectable()
export class AiTutorService {
  constructor(
    private prisma: PrismaService,
    private config: ConfigService,
    private billingService: BillingSubscriptionsService,
    private achievements: AchievementsService,
    private brain: TutorBrainService
  ) {}

  // ---------- conversations ----------
  async createConversation(userId: string, dto: CreateConversationDto) {
    return this.prisma.aiTutorConversation.create({
      data: {
        userId,
        title: dto.title?.trim() || "New conversation",
        context: dto.context as any,
        contextId: dto.contextId,
      },
    });
  }

  async listConversations(userId: string, archived = false) {
    return this.prisma.aiTutorConversation.findMany({
      where: { userId, archivedAt: archived ? { not: null } : null },
      orderBy: [{ pinned: "desc" }, { lastMessageAt: "desc" }],
      take: MAX_LISTED,
    });
  }

  async getConversation(userId: string, id: string) {
    const conv = await this.prisma.aiTutorConversation.findUnique({
      where: { id },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });
    if (!conv) throw new NotFoundException(CHAT_GONE);
    if (conv.userId !== userId) throw new ForbiddenException("Not yours");
    return conv;
  }

  async updateConversation(
    userId: string,
    id: string,
    dto: UpdateConversationDto
  ) {
    const conv = await this.prisma.aiTutorConversation.findUnique({
      where: { id },
    });
    if (!conv) throw new NotFoundException(CHAT_GONE);
    if (conv.userId !== userId) throw new ForbiddenException("Not yours");

    return this.prisma.aiTutorConversation.update({
      where: { id },
      data: {
        title: dto.title,
        context: dto.context as any,
        contextId: dto.contextId,
        pinned: dto.pinned,
        archivedAt: dto.archive === undefined ? undefined : dto.archive ? new Date() : null,
      },
    });
  }

  async deleteConversation(userId: string, id: string) {
    const conv = await this.prisma.aiTutorConversation.findUnique({
      where: { id },
    });
    if (!conv) throw new NotFoundException(CHAT_GONE);
    if (conv.userId !== userId) throw new ForbiddenException("Not yours");
    await this.prisma.aiTutorConversation.delete({ where: { id } });
    return { message: "Conversation deleted" };
  }

  // ---------- messages ----------
  async sendMessage(userId: string, conversationId: string, dto: SendMessageDto) {
    const conv = await this.prisma.aiTutorConversation.findUnique({
      where: { id: conversationId },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });
    if (!conv) throw new NotFoundException(CHAT_GONE);
    if (conv.userId !== userId) throw new ForbiddenException("Not yours");

    const giveBack = await this.enforceAndConsumeChatQuota(userId);

    const userMessage = await this.prisma.aiTutorMessage.create({
      data: {
        conversationId,
        role: "USER",
        content: dto.content,
      },
    });

    // First-message titling: take first 60 chars of the user prompt
    if (conv.messages.length === 0 && conv.title === "New conversation") {
      await this.prisma.aiTutorConversation.update({
        where: { id: conversationId },
        data: { title: titleOf(dto.content) },
      });
    }

    const reply = await this.brain.reply(userId, [...conv.messages, userMessage]);
    if (reply.answered) {
      void this.achievements
        .recordActivity(userId, "AI_TUTOR_MESSAGES", 1)
        .catch(() => undefined);
    } else {
      await giveBack();
    }

    try {
      const assistantMessage = await this.prisma.aiTutorMessage.create({
        data: {
          conversationId,
          role: "ASSISTANT",
          content: reply.text,
          attachments: reply.attachments.length
            ? (reply.attachments as unknown as Prisma.InputJsonValue)
            : undefined,
          model: reply.model,
          tokensIn: reply.tokensIn,
          tokensOut: reply.tokensOut,
        },
      });
      // A chat that is used again belongs in the list.
      await this.prisma.aiTutorConversation.update({
        where: { id: conversationId },
        data: { lastMessageAt: new Date(), archivedAt: null },
      });
      return { userMessage, assistantMessage };
    } catch (e) {
      // P2003 and P2025: the chat was deleted while the tutor was thinking.
      if (e instanceof Prisma.PrismaClientKnownRequestError && ["P2003", "P2025"].includes(e.code)) {
        throw new NotFoundException(CHAT_GONE);
      }
      throw e;
    }
  }

  /** Parse integer env with safe fallback (Nest Config env vars are often strings). */
  private getConfigInt(key: string, fallback: number): number {
    const raw = this.config.get<string | number | undefined>(key);
    if (raw === undefined || raw === null || raw === "") return fallback;
    const n = typeof raw === "number" ? raw : Number.parseInt(String(raw), 10);
    return Number.isFinite(n) ? n : fallback;
  }

  /**
   * Resolves chat quota from merged subscription entitlements + platform defaults.
   * - If `aitutor.chat` is missing → use env default (AI_TUTOR_CHAT_LIMIT_WITHOUT_ENTITLEMENT, default 5).
   * - If `enabled: false` → quota 0 (explicitly disabled on package).
   * - If present with numeric `limit` → admin/package quota (+ period).
   * - If present but no numeric limit → AI_TUTOR_CHAT_FALLBACK_LIMIT (default 20) so misconfigured packages still behave predictably.
   */
  private resolveAiTutorChatQuota(entitlements: Record<string, unknown>): {
    limit: number;
    period: "DAY" | "MONTH";
    source: "admin" | "platform_default_no_entitlement" | "platform_fallback_entitled";
  } {
    const limitWithoutEntitlement = this.getConfigInt(
      "AI_TUTOR_CHAT_LIMIT_WITHOUT_ENTITLEMENT",
      5
    );
    const fallbackWhenEntitledNoNumericLimit = this.getConfigInt(
      "AI_TUTOR_CHAT_FALLBACK_LIMIT",
      20
    );
    const periodWhenWithoutEntitlementRaw =
      this.config.get<string>("AI_TUTOR_CHAT_PERIOD_WITHOUT_ENTITLEMENT") || "DAY";
    const periodWhenWithoutEntitlement: "DAY" | "MONTH" =
      String(periodWhenWithoutEntitlementRaw).toUpperCase() === "MONTH"
        ? "MONTH"
        : "DAY";

    const raw = entitlements["aitutor.chat"];
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return {
        limit: limitWithoutEntitlement,
        period: periodWhenWithoutEntitlement,
        source: "platform_default_no_entitlement",
      };
    }

    const payload = raw as Record<string, unknown>;
    if (payload.enabled === false) {
      return {
        limit: 0,
        period: "DAY",
        source: "platform_default_no_entitlement",
      };
    }

    const adminLimit =
      typeof payload.limit === "number" && Number.isFinite(payload.limit)
        ? payload.limit
        : null;
    const adminPeriod =
      typeof payload.period === "string" &&
      String(payload.period).toUpperCase() === "MONTH"
        ? "MONTH"
        : "DAY";

    if (adminLimit !== null) {
      return {
        limit: adminLimit,
        period: adminPeriod,
        source: "admin",
      };
    }

    // Package grants AI Tutor (enabled) but no numeric limit merged — use fallback ceiling.
    return {
      limit: fallbackWhenEntitledNoNumericLimit,
      period: adminPeriod,
      source: "platform_fallback_entitled",
    };
  }

  /** Counts a message; the function it returns takes it back. */
  private async enforceAndConsumeChatQuota(userId: string): Promise<() => Promise<unknown>> {
    const features = await this.billingService.getUserFeatures(userId);
    if (!features.includes("aitutor.chat")) {
      throw new ForbiddenException(
        "AI Tutor is not included in your current plan. Upgrade to continue."
      );
    }

    const sub = await this.billingService.getCurrentSubscription(userId);
    const planFeatures = sub?.plan?.featuresJson;
    let limit = this.config.get<number>("AI_TUTOR_CHAT_FALLBACK_LIMIT", 20);
    if (Array.isArray(planFeatures)) {
      const chatFeature = planFeatures.find(
        (f: any) => f?.key === "aitutor.chat" && typeof f?.limit === "number"
      ) as { limit?: number } | undefined;
      if (chatFeature?.limit != null) limit = chatFeature.limit;
    }

    const now = new Date();
    const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0));
    const periodEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0));

    if (limit <= 0) {
      throw new ForbiddenException("AI Tutor chat quota is not available on your plan.");
    }

    const today = { userId, featureKey: "aitutor.chat", periodStart, periodEnd };
    // Makes today's row if it isn't there yet; two messages at once may both try.
    await this.prisma.billingFeatureUsage.createMany({
      data: { ...today, usedCount: 0 },
      skipDuplicates: true,
    });
    // Checked and counted in one statement, so that messages sent at once can't pass the limit.
    // (updateMany would read first and write after.)
    const counted = await this.prisma.$executeRaw`
      UPDATE billing_feature_usages SET usedCount = usedCount + 1, updatedAt = UTC_TIMESTAMP(3)
      WHERE userId = ${userId} AND featureKey = 'aitutor.chat'
        AND periodStart = ${periodStart} AND periodEnd = ${periodEnd} AND usedCount < ${limit}`;
    if (counted === 0) {
      throw new ForbiddenException(
        `AI Tutor chat limit reached (${limit}/${limit} today). Upgrade your plan or wait until your quota resets.`
      );
    }
    return () =>
      this.prisma.billingFeatureUsage.updateMany({
        where: { ...today, usedCount: { gt: 0 } },
        data: { usedCount: { decrement: 1 } },
      });
  }
}
