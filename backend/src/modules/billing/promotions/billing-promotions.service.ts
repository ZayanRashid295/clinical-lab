import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { BillingCoupon, BillingInterval, BillingPromotionType } from "@prisma/client";
import { PrismaService } from "../../../common/prisma/prisma.service";
import {
  ACTIVE_ACCESS_STATUSES,
} from "../billing.types";
import {
  buildPromotionQuote,
  parseJsonStringArray,
  PromotionQuoteResult,
} from "./promotion-pricing.util";
import { discountDuration, freeAccessEnd, wasActivated } from "../subscription-access.util";
import { CreatePromotionDto } from "./dto/create-promotion.dto";
import { UpdatePromotionDto } from "./dto/update-promotion.dto";
import { QueryPromotionDto } from "./dto/query-promotion.dto";

export class PromotionValidationError extends BadRequestException {
  constructor(message: string) {
    super({ message, code: "PROMOTION_INVALID" });
  }
}

export type CheckoutQuote = PromotionQuoteResult & {
  /** Why the promotion code can't be used. */
  error?: string;
  trialDays: number;
  dueToday: number;
  /** How long the discount counts. */
  discount: ReturnType<typeof discountDuration> | null;
  /** When access that costs nothing stops; null when it goes on. */
  accessEndsAt: Date | null;
};

@Injectable()
export class BillingPromotionsService {
  constructor(private prisma: PrismaService) {}

  async findAll(query: QueryPromotionDto) {
    const where: Record<string, unknown> = { archivedAt: null };
    if (query.search) {
      where.OR = [
        { code: { contains: query.search } },
        { name: { contains: query.search } },
        { description: { contains: query.search } },
      ];
    }
    if (query.isActive !== undefined) where.isActive = query.isActive;
    if (query.type) where.type = query.type;

    const [data, total] = await Promise.all([
      this.prisma.billingCoupon.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: query.skip ?? 0,
        take: query.take ?? 50,
        include: {
          _count: { select: { redemptions: true } },
          plan: { select: { id: true, name: true } },
        },
      }),
      this.prisma.billingCoupon.count({ where }),
    ]);

    return { data, total };
  }

  async findById(id: string) {
    const promo = await this.prisma.billingCoupon.findFirst({
      where: { id, archivedAt: null },
      include: {
        _count: { select: { redemptions: true } },
        plan: { select: { id: true, name: true } },
      },
    });
    if (!promo) throw new NotFoundException("Promotion not found");
    return promo;
  }

  async findByCode(code: string) {
    return this.prisma.billingCoupon.findFirst({
      where: { code: code.toUpperCase().trim(), archivedAt: null },
    });
  }

  async create(dto: CreatePromotionDto, adminUserId?: string) {
    return this.prisma.billingCoupon.create({
      data: {
        code: dto.code.toUpperCase().trim(),
        name: dto.name,
        description: dto.description,
        type: dto.type ?? BillingPromotionType.PERCENTAGE,
        percentOff: dto.percentOff,
        amountOff: dto.amountOff,
        maxDiscountAmount: dto.maxDiscountAmount,
        currency: dto.currency ?? "USD",
        durationMonths: dto.durationMonths,
        durationCycles: dto.durationCycles,
        maxRedemptions: dto.maxRedemptions,
        maxRedemptionsPerUser: dto.maxRedemptionsPerUser ?? 1,
        planId: dto.planId,
        applicablePlanIds: dto.applicablePlanIds ?? [],
        applicableIntervals: dto.applicableIntervals ?? [],
        firstTimeOnly: dto.firstTimeOnly ?? false,
        existingCustomersOnly: dto.existingCustomersOnly ?? false,
        stackable: dto.stackable ?? false,
        autoApply: dto.autoApply ?? false,
        isActive: dto.isActive ?? true,
        validFrom: dto.validFrom ? new Date(dto.validFrom) : new Date(),
        validUntil: dto.validUntil ? new Date(dto.validUntil) : null,
        createdBy: adminUserId,
        updatedBy: adminUserId,
      },
    });
  }

  async update(id: string, dto: UpdatePromotionDto, adminUserId?: string) {
    await this.findById(id);
    return this.prisma.billingCoupon.update({
      where: { id },
      data: {
        ...dto,
        code: dto.code ? dto.code.toUpperCase().trim() : undefined,
        validFrom: dto.validFrom ? new Date(dto.validFrom) : undefined,
        validUntil: dto.validUntil ? new Date(dto.validUntil) : undefined,
        updatedBy: adminUserId,
      },
    });
  }

  async archive(id: string, adminUserId?: string) {
    await this.findById(id);
    return this.prisma.billingCoupon.update({
      where: { id },
      data: { archivedAt: new Date(), isActive: false, updatedBy: adminUserId },
    });
  }

  async duplicate(id: string, adminUserId?: string) {
    const source = await this.findById(id);
    const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
    return this.create(
      {
        code: `${source.code}-${suffix}`,
        name: source.name ? `${source.name} (Copy)` : undefined,
        description: source.description ?? undefined,
        type: source.type,
        percentOff: source.percentOff != null ? Number(source.percentOff) : undefined,
        amountOff: source.amountOff != null ? Number(source.amountOff) : undefined,
        maxDiscountAmount:
          source.maxDiscountAmount != null ? Number(source.maxDiscountAmount) : undefined,
        currency: source.currency ?? undefined,
        durationMonths: source.durationMonths ?? undefined,
        durationCycles: source.durationCycles ?? undefined,
        maxRedemptions: source.maxRedemptions ?? undefined,
        maxRedemptionsPerUser: source.maxRedemptionsPerUser ?? 1,
        planId: source.planId ?? undefined,
        applicablePlanIds: parseJsonStringArray(source.applicablePlanIds),
        applicableIntervals: parseJsonStringArray(source.applicableIntervals) as BillingInterval[],
        firstTimeOnly: source.firstTimeOnly,
        existingCustomersOnly: source.existingCustomersOnly,
        stackable: source.stackable,
        autoApply: source.autoApply,
        isActive: false,
        validFrom: source.validFrom.toISOString(),
        validUntil: source.validUntil?.toISOString(),
      },
      adminUserId
    );
  }

  async getRedemptions(promotionId: string) {
    return this.prisma.billingCouponRedemption.findMany({
      where: { couponId: promotionId },
      include: {
        user: { select: { id: true, email: true, firstName: true, lastName: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
  }

  /** What a checkout would cost, and what happens afterwards. */
  async quote(
    planId: string,
    interval: BillingInterval,
    promotionCode?: string,
    userId?: string
  ): Promise<CheckoutQuote> {
    const plan = await this.prisma.billingPlan.findFirst({
      where: { id: planId, deletedAt: null, isActive: true },
    });
    if (!plan) throw new NotFoundException("Plan not found");

    let promotion: BillingCoupon | null = null;
    let error: string | undefined;
    if (promotionCode?.trim()) {
      try {
        const found = await this.findByCode(promotionCode);
        if (!found) throw new PromotionValidationError("This promotion code is not valid.");
        const isFree = !buildPromotionQuote(plan, interval, found).requiresPayment;
        await this.assertPromotionEligible(found, planId, interval, userId, isFree);
        promotion = found;
      } catch (err) {
        if (!(err instanceof PromotionValidationError)) throw err;
        error = err.message;
      }
    }

    const quote = buildPromotionQuote(plan, interval, promotion);
    const trialDays =
      quote.requiresPayment && plan.trialEnabled && !(userId && (await this.hadPaidPlan(userId)))
        ? plan.trialDurationDays
        : 0;
    return {
      ...quote,
      ...(error ? { error } : {}),
      trialDays,
      dueToday: trialDays ? 0 : quote.finalAmount,
      discount: promotion && quote.discountAmount > 0 ? discountDuration(promotion, interval) : null,
      accessEndsAt: quote.requiresPayment ? null : freeAccessEnd(promotion, interval),
    };
  }

  /** Whether the person ever had a paid plan or its trial. There is one trial per person. */
  async hadPaidPlan(userId: string): Promise<boolean> {
    const subs = await this.prisma.billingSubscription.findMany({
      where: { userId, providerSubscriptionId: { not: null } },
      select: { providerSubscriptionId: true, metadataJson: true },
    });
    return subs.some(wasActivated);
  }

  /** Why a promotion doesn't fit a plan and cycle, or null when it does. */
  findMismatch(promotion: BillingCoupon, planId: string, interval: BillingInterval): string | null {
    const planIds = parseJsonStringArray(promotion.applicablePlanIds);
    if (
      (promotion.planId && promotion.planId !== planId) ||
      (planIds.length > 0 && !planIds.includes(planId))
    ) {
      return "This promotion does not apply to the selected plan.";
    }
    const intervals = parseJsonStringArray(promotion.applicableIntervals);
    if (intervals.length > 0 && !intervals.includes(interval)) {
      return "This promotion does not apply to the selected billing cycle.";
    }
    return null;
  }

  private async assertPromotionEligible(
    promotion: BillingCoupon,
    planId: string,
    interval: BillingInterval,
    userId: string | undefined,
    isFree: boolean
  ) {
    const now = new Date();

    if (!promotion.isActive) {
      throw new PromotionValidationError("This promotion is no longer active.");
    }
    if (promotion.validFrom > now) {
      throw new PromotionValidationError("This promotion is not active yet.");
    }
    if (promotion.validUntil && promotion.validUntil < now) {
      throw new PromotionValidationError("This promotion has expired.");
    }
    if (
      promotion.maxRedemptions != null &&
      promotion.redemptionCount >= promotion.maxRedemptions
    ) {
      throw new PromotionValidationError("This promotion has reached its usage limit.");
    }

    const mismatch = this.findMismatch(promotion, planId, interval);
    if (mismatch) throw new PromotionValidationError(mismatch);

    if (userId) {
      const userRedemptions = await this.prisma.billingCouponRedemption.count({
        where: { couponId: promotion.id, userId },
      });
      const perUserLimit = promotion.maxRedemptionsPerUser ?? 1;
      if (userRedemptions >= perUserLimit) {
        throw new PromotionValidationError("You have already used this promotion code.");
      }

      const hadSubscription = await this.prisma.billingSubscription.count({
        where: { userId },
      });

      // Free access before doesn't make someone a former customer, but it can't be had twice.
      const isNew = isFree ? hadSubscription === 0 : !(await this.hadPaidPlan(userId));
      if (promotion.firstTimeOnly && !isNew) {
        throw new PromotionValidationError("This promotion is only available for new subscribers.");
      }

      if (promotion.existingCustomersOnly && hadSubscription === 0) {
        throw new PromotionValidationError("This promotion is only available for existing customers.");
      }

      const activeSub = await this.prisma.billingSubscription.findFirst({
        where: {
          userId,
          status: { in: ACTIVE_ACCESS_STATUSES },
          providerSubscriptionId: { not: null },
        },
      });
      if (activeSub) {
        throw new PromotionValidationError("You already have an active subscription.");
      }
    }
  }

  async redeemInTransaction(
    tx: {
      billingCoupon: PrismaService["billingCoupon"];
      billingCouponRedemption: PrismaService["billingCouponRedemption"];
    },
    params: {
      promotionId: string;
      userId: string;
      subscriptionId: string;
      originalAmount: number;
      discountAmount: number;
      finalAmount: number;
      currency: string;
      billingInterval: BillingInterval;
      /** The discount was already given, so a limit reached meanwhile can't undo it. */
      alreadyPaid?: boolean;
    }
  ) {
    const promotion = await tx.billingCoupon.findUnique({
      where: { id: params.promotionId },
    });
    if (!promotion) {
      throw new PromotionValidationError("Promotion not found.");
    }
    const { count } = await tx.billingCoupon.updateMany({
      where: {
        id: params.promotionId,
        ...(promotion.maxRedemptions != null && !params.alreadyPaid
          ? { redemptionCount: { lt: promotion.maxRedemptions } }
          : {}),
      },
      data: { redemptionCount: { increment: 1 } },
    });
    if (!count) {
      throw new PromotionValidationError("This promotion has reached its usage limit.");
    }

    await tx.billingCouponRedemption.create({
      data: {
        couponId: params.promotionId,
        userId: params.userId,
        subscriptionId: params.subscriptionId,
        originalAmount: params.originalAmount,
        discountAmount: params.discountAmount,
        finalAmount: params.finalAmount,
        currency: params.currency,
        billingInterval: params.billingInterval,
      },
    });
  }
}
