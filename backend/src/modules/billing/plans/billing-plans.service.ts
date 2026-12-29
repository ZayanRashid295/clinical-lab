import { Injectable, NotFoundException, BadRequestException } from "@nestjs/common";
import { BillingInterval, Prisma } from "@prisma/client";
import { PrismaService } from "../../../common/prisma/prisma.service";
import { StripePaymentProvider } from "../providers/stripe-payment.provider";
import { stripeInterval } from "../billing.types";
import { getPlanPrice } from "../promotions/promotion-pricing.util";
import { CreatePlanDto } from "./dto/create-plan.dto";
import { UpdatePlanDto } from "./dto/update-plan.dto";

@Injectable()
export class BillingPlansService {
  constructor(
    private prisma: PrismaService,
    private stripe: StripePaymentProvider
  ) {}

  async findPublic() {
    return this.prisma.billingPlan.findMany({
      where: { isActive: true, isPublic: true, deletedAt: null },
      orderBy: { displayOrder: "asc" },
    });
  }

  async findAll(includeInactive = false) {
    return this.prisma.billingPlan.findMany({
      where: includeInactive ? { deletedAt: null } : { isActive: true, deletedAt: null },
      orderBy: { displayOrder: "asc" },
    });
  }

  async findById(id: string) {
    const plan = await this.prisma.billingPlan.findFirst({
      where: { id, deletedAt: null },
    });
    if (!plan) throw new NotFoundException("Plan not found");
    return plan;
  }

  async create(dto: CreatePlanDto) {
    if (dto.isDefault) {
      await this.prisma.billingPlan.updateMany({
        where: { isDefault: true },
        data: { isDefault: false },
      });
    }

    const product = await this.stripe.createProduct({
      name: dto.name,
      description: dto.description,
    });

    const monthlyPrice = await this.stripe.createPrice({
      productId: product.productId,
      amount: Number(dto.monthlyPrice),
      currency: dto.currency ?? "USD",
      interval: "month",
    });

    const yearlyPrice = await this.stripe.createPrice({
      productId: product.productId,
      amount: Number(dto.yearlyPrice),
      currency: dto.currency ?? "USD",
      interval: "year",
    });

    return this.prisma.billingPlan.create({
      data: {
        name: dto.name,
        description: dto.description,
        monthlyPrice: dto.monthlyPrice,
        yearlyPrice: dto.yearlyPrice,
        currency: dto.currency ?? "USD",
        trialEnabled: dto.trialEnabled ?? false,
        trialDurationDays: dto.trialDurationDays ?? 0,
        featuresJson: (dto.features ?? []) as unknown as Prisma.InputJsonValue,
        displayOrder: dto.displayOrder ?? 0,
        isPopular: dto.isPopular ?? false,
        isActive: dto.isActive ?? true,
        isPublic: dto.isPublic ?? true,
        isDefault: dto.isDefault ?? false,
        maxUsers: dto.maxUsers,
        storageLimitMb: dto.storageLimitMb,
        apiLimitMonthly: dto.apiLimitMonthly,
        stripeProductId: product.productId,
        stripeMonthlyPriceId: monthlyPrice.priceId,
        stripeYearlyPriceId: yearlyPrice.priceId,
      },
    });
  }

  async update(id: string, dto: UpdatePlanDto) {
    const plan = await this.findById(id);

    if (dto.isDefault) {
      await this.prisma.billingPlan.updateMany({
        where: { isDefault: true, id: { not: id } },
        data: { isDefault: false },
      });
    }

    if (plan.stripeProductId && (dto.name || dto.description)) {
      await this.stripe.updateProduct(plan.stripeProductId, {
        name: dto.name ?? plan.name,
        description: dto.description ?? plan.description ?? undefined,
      });
    }

    return this.prisma.billingPlan.update({
      where: { id },
      data: {
        name: dto.name,
        description: dto.description,
        monthlyPrice: dto.monthlyPrice,
        yearlyPrice: dto.yearlyPrice,
        currency: dto.currency,
        trialEnabled: dto.trialEnabled,
        trialDurationDays: dto.trialDurationDays,
        featuresJson: dto.features as unknown as Prisma.InputJsonValue | undefined,
        displayOrder: dto.displayOrder,
        isPopular: dto.isPopular,
        isActive: dto.isActive,
        isPublic: dto.isPublic,
        isDefault: dto.isDefault,
        maxUsers: dto.maxUsers,
        storageLimitMb: dto.storageLimitMb,
        apiLimitMonthly: dto.apiLimitMonthly,
      },
    });
  }

  async remove(id: string) {
    const activeCount = await this.prisma.billingSubscription.count({
      where: {
        planId: id,
        status: { in: ["TRIALING", "ACTIVE", "PAST_DUE"] },
      },
    });
    if (activeCount > 0) {
      throw new BadRequestException("Cannot delete plan with active subscriptions");
    }
    return this.prisma.billingPlan.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });
  }

  /**
   * The Stripe price for a plan. A new one is made when the plan's price was changed, or when the
   * stored one belongs to other Stripe keys. Running subscriptions keep their old price.
   */
  async getStripePriceId(planId: string, interval: BillingInterval): Promise<string> {
    const plan = await this.findById(planId);
    const yearly = interval === BillingInterval.YEARLY;
    const known = yearly ? plan.stripeYearlyPriceId : plan.stripeMonthlyPriceId;
    const wanted = {
      amount: getPlanPrice(plan, interval),
      currency: plan.currency,
      interval: stripeInterval(interval),
    };
    if (known && (await this.stripe.priceMatches(known, wanted))) return known;

    const productId =
      plan.stripeProductId && (await this.stripe.productExists(plan.stripeProductId))
        ? plan.stripeProductId
        : (
            await this.stripe.createProduct({
              name: plan.name,
              description: plan.description ?? undefined,
            })
          ).productId;
    const { priceId } = await this.stripe.createPrice({ productId, ...wanted });
    await this.prisma.billingPlan.update({
      where: { id: plan.id },
      data: {
        stripeProductId: productId,
        ...(yearly ? { stripeYearlyPriceId: priceId } : { stripeMonthlyPriceId: priceId }),
      },
    });
    return priceId;
  }
}
