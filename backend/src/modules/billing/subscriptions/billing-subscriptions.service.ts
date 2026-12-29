import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import {
  BillingCoupon,
  BillingInterval,
  BillingInvoiceStatus,
  BillingPaymentStatus,
  BillingPlan,
  BillingSubscription,
  BillingSubscriptionStatus,
  Prisma,
  User,
} from "@prisma/client";
import { PrismaService } from "../../../common/prisma/prisma.service";
import { CARD_DECLINED, StripePaymentProvider } from "../providers/stripe-payment.provider";
import {
  CardDetails,
  ProviderInvoice,
  SubscriptionSnapshot,
} from "../providers/payment-provider.interface";
import { BillingPlansService } from "../plans/billing-plans.service";
import { BillingEmailService } from "../emails/billing-email.service";
import { BillingPromotionsService, CheckoutQuote } from "../promotions/billing-promotions.service";
import { calculateDiscountAmount, getPlanPrice, roundMoney } from "../promotions/promotion-pricing.util";
import { ACTIVE_ACCESS_STATUSES, mapStripeStatus, parsePlanFeatures } from "../billing.types";
import {
  accessEndsAt,
  accessKind,
  hasEnded,
  isPaidThroughStripe,
  metaOf,
  nextCharge,
  wasActivated,
} from "../subscription-access.util";
import { SubscribeDto } from "./dto/subscribe.dto";
import { ChangePlanDto } from "./dto/change-plan.dto";

/** The billing event that remembers a person's Stripe customer. */
const CUSTOMER_EVENT = "stripe.customer";

const INVOICE_STATUS: Record<string, BillingInvoiceStatus> = {
  draft: BillingInvoiceStatus.DRAFT,
  open: BillingInvoiceStatus.OPEN,
  paid: BillingInvoiceStatus.PAID,
  void: BillingInvoiceStatus.VOID,
  uncollectible: BillingInvoiceStatus.UNCOLLECTIBLE,
};

const PAYMENT_FOR: Record<string, string> = {
  subscription_create: "First payment",
  subscription_cycle: "Subscription renewal",
  subscription_update: "Plan change",
};

@Injectable()
export class BillingSubscriptionsService {
  private readonly logger = new Logger(BillingSubscriptionsService.name);
  private readonly turns = new Map<string, Promise<unknown>>();

  constructor(
    private prisma: PrismaService,
    private stripe: StripePaymentProvider,
    private plansService: BillingPlansService,
    private emailService: BillingEmailService,
    private promotionsService: BillingPromotionsService
  ) {}

  /** The subscription that gives access right now, if any. */
  async getCurrentSubscription(userId: string) {
    const subs = await this.prisma.billingSubscription.findMany({
      where: {
        userId,
        status: { in: ACTIVE_ACCESS_STATUSES },
      },
      include: { plan: true, coupon: true },
      orderBy: { createdAt: "desc" },
    });
    return subs.find((sub) => !hasEnded(sub)) ?? null;
  }

  async getUserFeatures(userId: string): Promise<string[]> {
    const sub = await this.getCurrentSubscription(userId);
    if (!sub) {
      const defaultPlan = await this.prisma.billingPlan.findFirst({
        where: { isDefault: true, isActive: true, deletedAt: null },
      });
      if (!defaultPlan) return [];
      return parsePlanFeatures(defaultPlan.featuresJson)
        .filter((f) => f.enabled !== false)
        .map((f) => f.key);
    }
    return parsePlanFeatures(sub.plan.featuresJson)
      .filter((f) => f.enabled !== false)
      .map((f) => f.key);
  }

  async hasFeature(userId: string, featureKey: string): Promise<boolean> {
    const features = await this.getUserFeatures(userId);
    return features.includes(featureKey);
  }

  private static normalizeRoles(roles: unknown): string[] {
    if (!roles) return [];
    const list = Array.isArray(roles) ? roles : [roles];
    return list
      .map((r: { name?: string; role?: { name?: string } } | string) =>
        typeof r === "string" ? r : r.name || r.role?.name
      )
      .filter((name): name is string => Boolean(name));
  }

  private static isAdminRole(roles: string[]): boolean {
    return roles.includes("ADMIN") || roles.includes("SUPERADMIN");
  }

  /** Requires an active subscription with qbank.access (admins bypass). */
  async assertCanUseQbank(userId: string | undefined, roles?: unknown): Promise<void> {
    const normalizedRoles = BillingSubscriptionsService.normalizeRoles(roles);
    if (BillingSubscriptionsService.isAdminRole(normalizedRoles)) return;

    if (!userId) {
      throw new ForbiddenException("User not authenticated");
    }

    const sub = await this.getCurrentSubscription(userId);
    if (!sub) {
      throw new ForbiddenException(
        "Access denied. Missing features: Qbank Access. Please upgrade your plan."
      );
    }

    const features = await this.getUserFeatures(userId);
    if (!features.includes("qbank.access")) {
      throw new ForbiddenException(
        "Access denied. Missing features: Qbank Access. Please upgrade your plan."
      );
    }
  }

  async createSetupIntent(userId: string) {
    const user = await this.findUser(userId);
    return this.inTurn(userId, async () =>
      this.stripe.createSetupIntent({
        customerId: await this.getCustomer(user),
        metadata: { userId },
      })
    );
  }

  /** One billing action per person at a time, so a double click or a message from Stripe can't interfere. */
  private async inTurn<T>(userId: string, action: () => Promise<T>): Promise<T> {
    const previous = this.turns.get(userId) ?? Promise.resolve();
    const run = previous.catch(() => undefined).then(action);
    this.turns.set(userId, run);
    try {
      return await run;
    } finally {
      if (this.turns.get(userId) === run) this.turns.delete(userId);
    }
  }

  private async findUser(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException("User not found");
    return user;
  }

  /** The person's one Stripe customer. It is remembered, as a card only works for the customer it was entered for. */
  private async getCustomer(user: User): Promise<string> {
    const known = await this.prisma.billingEvent.findFirst({
      where: { userId: user.id, type: CUSTOMER_EVENT },
      orderBy: { createdAt: "desc" },
    });
    const knownId = (known?.payload as { customerId?: string } | undefined)?.customerId;
    if (knownId && (await this.stripe.customerExists(knownId))) return knownId;

    const { customerId } = await this.stripe.createCustomer({
      email: user.email,
      name: `${user.firstName} ${user.lastName}`.trim(),
      metadata: { userId: user.id },
    });
    await this.logEvent(user.id, CUSTOMER_EVENT, { customerId });
    return customerId;
  }

  /** Hidden or deleted plans can't be chosen by the user (admins assign those directly). */
  private async findAvailablePlan(planId: string) {
    const plan = await this.plansService.findById(planId);
    if (!plan.isActive || !plan.isPublic) throw new BadRequestException("Plan is not available");
    return plan;
  }

  async subscribe(userId: string, dto: SubscribeDto) {
    const user = await this.findUser(userId);
    return this.inTurn(userId, async () => {
      const plan = await this.findAvailablePlan(dto.planId);
      const interval = dto.billingInterval ?? BillingInterval.MONTHLY;

      const existing = await this.getCurrentSubscription(userId);
      if (existing && isPaidThroughStripe(existing)) {
        throw new BadRequestException(
          "You already have a paid plan. Change it under My subscription."
        );
      }

      const code = dto.promotionCode ?? dto.couponCode;
      const quote = await this.promotionsService.quote(plan.id, interval, code, userId);
      if (quote.error) throw new BadRequestException(quote.error);
      if (dto.expectedAmount !== undefined && dto.expectedAmount !== quote.finalAmount) {
        throw new ConflictException("The price has changed. Please check it and try again.");
      }

      if (!quote.requiresPayment) return this.startFree(user, plan, interval, quote);
      if (!dto.paymentMethodId) {
        throw new BadRequestException("Payment method is required for this subscription");
      }
      return this.startPaid(user, plan, dto.paymentMethodId, interval, quote);
    });
  }

  private quoteMetadata(quote: CheckoutQuote) {
    return {
      promotionCode: quote.promotion?.code ?? null,
      originalAmount: quote.originalAmount,
      discountAmount: quote.discountAmount,
      finalAmount: quote.finalAmount,
    };
  }

  /** Access that costs nothing. It ends after the time the promotion is for. */
  private async startFree(
    user: User,
    plan: BillingPlan,
    interval: BillingInterval,
    quote: CheckoutQuote
  ) {
    const now = new Date();
    const subscription = await this.prisma.$transaction(async (tx) => {
      const created = await tx.billingSubscription.create({
        data: {
          userId: user.id,
          planId: plan.id,
          status: BillingSubscriptionStatus.ACTIVE,
          billingInterval: interval,
          currentPeriodStart: now,
          currentPeriodEnd: quote.accessEndsAt,
          couponId: quote.promotion?.id ?? null,
          metadataJson: {
            ...this.quoteMetadata(quote),
            activatedWithoutPayment: true,
            endsAtPeriodEnd: !!quote.accessEndsAt,
          },
        },
        include: { plan: true },
      });
      if (quote.promotion) {
        await this.promotionsService.redeemInTransaction(tx, {
          promotionId: quote.promotion.id,
          userId: user.id,
          subscriptionId: created.id,
          originalAmount: quote.originalAmount,
          discountAmount: quote.discountAmount,
          finalAmount: quote.finalAmount,
          currency: plan.currency,
          billingInterval: interval,
        });
      }
      await this.endFreeAccess(tx, user.id, created.id);
      return created;
    });

    await this.logEvent(user.id, "subscription.created", {
      subscriptionId: subscription.id,
      promotionCode: quote.promotion?.code,
      freeActivation: true,
    });
    await this.emailService.sendSubscriptionActivated(user, subscription);
    return subscription;
  }

  private endFreeAccess(tx: Prisma.TransactionClient, userId: string, exceptId: string) {
    return tx.billingSubscription.updateMany({
      where: {
        userId,
        id: { not: exceptId },
        providerSubscriptionId: null,
        status: { in: ACTIVE_ACCESS_STATUSES },
      },
      data: { status: BillingSubscriptionStatus.EXPIRED, endedAt: new Date() },
    });
  }

  private async startPaid(
    user: User,
    plan: BillingPlan,
    paymentMethodId: string,
    interval: BillingInterval,
    quote: CheckoutQuote
  ) {
    const customerId = await this.getCustomer(user);
    const card = await this.stripe.useCard(customerId, paymentMethodId);
    const priceId = await this.plansService.getStripePriceId(plan.id, interval);
    await this.dropUnfinished(user.id);

    // "First cycle only" together with a trial: the discount belongs to the first real charge.
    const discountLater = quote.trialDays > 0 && quote.discount?.duration === "once";
    const given =
      quote.promotion && quote.discount && !discountLater
        ? await this.createStripeDiscount(quote.promotion.id, quote, quote.discount)
        : null;

    const started = await this.stripe.createSubscription({
      customerId,
      priceId,
      paymentMethodId,
      trialDays: quote.trialDays || undefined,
      couponId: given?.couponId,
      metadata: { userId: user.id, planId: plan.id, promotionCode: quote.promotion?.code ?? "" },
    });

    let id: string;
    try {
      let creditId: string | null = null;
      if (discountLater) {
        creditId = await this.stripe.creditNextInvoice({
          customerId,
          subscriptionId: started.subscriptionId,
          amount: quote.discountAmount,
          currency: quote.currency,
          description: `Promotion ${quote.promotion?.code}`,
        });
      }
      const status = mapStripeStatus(started.status);
      if (!ACTIVE_ACCESS_STATUSES.includes(status) && !started.needsConfirmation) {
        throw new BadRequestException(started.declineMessage || CARD_DECLINED);
      }
      ({ id } = await this.prisma.billingSubscription.create({
        data: {
          userId: user.id,
          planId: plan.id,
          status: BillingSubscriptionStatus.INCOMPLETE,
          billingInterval: interval,
          providerCustomerId: customerId,
          providerSubscriptionId: started.subscriptionId,
          couponId: quote.promotion?.id ?? null,
          metadataJson: {
            ...this.quoteMetadata(quote),
            discountPercent: given?.percentOff ?? null,
            creditId,
          },
        },
      }));
    } catch (err) {
      // Without a record here nobody could use or cancel it.
      await this.stripe.cancelSubscription(started.subscriptionId, false).catch((e: Error) =>
        this.logger.error(`Could not cancel ${started.subscriptionId}: ${e.message}`)
      );
      throw err;
    }

    await this.saveCard(user.id, paymentMethodId, card);
    const subscription = await this.applySnapshot(id, started);
    return {
      ...subscription,
      requiresAction: started.needsConfirmation,
      clientSecret: started.needsConfirmation ? started.clientSecret : null,
    };
  }

  private async createStripeDiscount(
    promotionId: string,
    quote: CheckoutQuote,
    { duration, months }: NonNullable<CheckoutQuote["discount"]>
  ) {
    const promotion = await this.promotionsService.findById(promotionId);
    const percentOff = Number(promotion.percentOff ?? 0);
    // A percentage follows a later plan change. With an upper limit it has to be an amount.
    const usePercent =
      duration !== "once" &&
      promotion.type !== "FIXED_AMOUNT" &&
      percentOff > 0 &&
      quote.discountAmount === roundMoney((quote.originalAmount * percentOff) / 100);
    const couponId = await this.stripe.createDiscount({
      name: promotion.code,
      currency: quote.currency,
      duration,
      // A long trial would use up part of the months.
      months: months && quote.trialDays >= 28 ? months + 1 : months,
      ...(usePercent ? { percentOff } : { amountOff: quote.discountAmount }),
    });
    return { couponId, percentOff: usePercent ? percentOff : null };
  }

  /** Stops earlier attempts that were never paid, so they can't be charged later on. */
  private async dropUnfinished(userId: string) {
    const unfinished = await this.prisma.billingSubscription.findMany({
      where: {
        userId,
        providerSubscriptionId: { not: null },
        status: {
          in: [
            BillingSubscriptionStatus.INCOMPLETE,
            BillingSubscriptionStatus.PAYMENT_FAILED,
            BillingSubscriptionStatus.PAUSED,
          ],
        },
      },
    });
    for (const sub of unfinished) {
      const current = await this.stripe.getSubscription(sub.providerSubscriptionId!);
      if (current && !["canceled", "incomplete_expired"].includes(current.status)) {
        await this.stripe.cancelSubscription(sub.providerSubscriptionId!, false);
      }
      await this.prisma.billingSubscription.update({
        where: { id: sub.id },
        data: { status: BillingSubscriptionStatus.EXPIRED, endedAt: new Date() },
      });
    }
  }

  private async saveCard(userId: string, paymentMethodId: string, card: CardDetails) {
    const data = {
      cardBrand: card.brand,
      cardLast4: card.last4,
      cardExpMonth: card.expMonth,
      cardExpYear: card.expYear,
      isDefault: true,
      isActive: true,
    };
    await this.prisma.billingPaymentMethod.updateMany({
      where: { userId, isDefault: true },
      data: { isDefault: false },
    });
    return this.prisma.billingPaymentMethod.upsert({
      where: {
        provider_providerMethodId: { provider: "stripe", providerMethodId: paymentMethodId },
      },
      create: { userId, provider: "stripe", providerMethodId: paymentMethodId, ...data },
      update: data,
    });
  }

  /** Takes over what Stripe says about a subscription, and starts the access once it is paid. */
  private async applySnapshot(id: string, now: SubscriptionSnapshot) {
    const status = mapStripeStatus(now.status);
    const before = await this.prisma.billingSubscription.update({
      where: { id },
      data: {
        status,
        trialStart: now.trialStart,
        trialEnd: now.trialEnd,
        currentPeriodStart: now.currentPeriodStart,
        currentPeriodEnd: now.currentPeriodEnd,
        cancelAtPeriodEnd: now.cancelAtPeriodEnd,
        canceledAt: now.canceledAt,
        endedAt: now.endedAt,
      },
      include: { user: true, plan: true, coupon: true },
    });

    if (ACTIVE_ACCESS_STATUSES.includes(status) && !wasActivated(before)) {
      await this.activate(before);
    }
    if (now.latestInvoice) await this.recordStripeInvoice(before, now.latestInvoice);

    return this.prisma.billingSubscription.findUniqueOrThrow({
      where: { id },
      include: { plan: true },
    });
  }

  private async activate(sub: BillingSubscription & { user: User; plan: BillingPlan }) {
    const meta = metaOf(sub);
    await this.prisma.$transaction(async (tx) => {
      await tx.billingSubscription.update({
        where: { id: sub.id },
        data: { metadataJson: { ...meta, activated: true } as Prisma.InputJsonObject },
      });
      if (sub.couponId) {
        await this.promotionsService.redeemInTransaction(tx, {
          promotionId: sub.couponId,
          userId: sub.userId,
          subscriptionId: sub.id,
          originalAmount: Number(meta.originalAmount ?? 0),
          discountAmount: Number(meta.discountAmount ?? 0),
          finalAmount: Number(meta.finalAmount ?? 0),
          currency: sub.plan.currency,
          billingInterval: sub.billingInterval,
          alreadyPaid: true,
        });
      }
      await this.endFreeAccess(tx, sub.userId, sub.id);
    });

    await this.logEvent(sub.userId, "subscription.created", { subscriptionId: sub.id });
    if (sub.status === BillingSubscriptionStatus.TRIALING) {
      await this.emailService.sendTrialStarted(sub.user, sub);
    } else {
      await this.emailService.sendSubscriptionActivated(sub.user, sub);
    }
  }

  /** Keeps an invoice and its payment once, however often and in whichever order Stripe reports them. */
  private async recordStripeInvoice(
    sub: BillingSubscription & { user: User },
    invoice: ProviderInvoice
  ) {
    const amount = (invoice.amount_due ?? 0) / 100;
    if (amount <= 0) return; // a trial starts with an empty invoice
    const currency = (invoice.currency ?? "usd").toUpperCase();
    const status = INVOICE_STATUS[invoice.status ?? ""] ?? BillingInvoiceStatus.OPEN;
    const paid = status === BillingInvoiceStatus.PAID;
    const known = await this.prisma.billingInvoice.findUnique({
      where: { providerInvoiceId: invoice.id },
    });
    if (!known) {
      await this.prisma.billingInvoice.create({
        data: {
          userId: sub.userId,
          subscriptionId: sub.id,
          invoiceNumber: invoice.number ?? `INV-${invoice.id}`,
          amount,
          currency,
          providerInvoiceId: invoice.id,
          status,
          periodStart: invoice.period_start ? new Date(invoice.period_start * 1000) : null,
          periodEnd: invoice.period_end ? new Date(invoice.period_end * 1000) : null,
          paidAt: paid ? new Date() : null,
        },
      });
    } else if (known.status !== status && known.status !== BillingInvoiceStatus.PAID) {
      await this.prisma.billingInvoice.update({
        where: { id: known.id },
        data: {
          status,
          invoiceNumber: invoice.number ?? undefined,
          paidAt: paid ? new Date() : null,
        },
      });
    }

    if (!paid || known?.status === BillingInvoiceStatus.PAID) return;
    const amountPaid = (invoice.amount_paid ?? 0) / 100;
    if (amountPaid <= 0) return;
    await this.recordPayment(
      sub.userId,
      sub.id,
      amountPaid,
      currency,
      invoice.id,
      BillingPaymentStatus.SUCCEEDED,
      PAYMENT_FOR[invoice.billing_reason ?? ""] ?? "Subscription"
    );
    await this.emailService.sendPaymentSuccessful(sub.user, sub, amountPaid);
  }

  /** Brings one subscription up to date with Stripe. Returns null when it isn't one of ours. */
  async syncFromStripe(providerSubscriptionId: string, invoice?: ProviderInvoice) {
    const now = await this.stripe.getSubscription(providerSubscriptionId);
    if (!now) return null;
    const find = () =>
      this.prisma.billingSubscription.findUnique({
        where: { providerSubscriptionId },
        include: { user: true, plan: true },
      });
    const userId = (await find())?.userId ?? now.userId;
    if (!userId) return null;
    // A message can arrive while the checkout is still being saved: wait for it.
    return this.inTurn(userId, async () => {
      const sub = await find();
      if (!sub) return null;
      const current = await this.stripe.getSubscription(providerSubscriptionId);
      if (current) await this.applySnapshot(sub.id, current);
      if (invoice) await this.recordStripeInvoice(sub, invoice);
      return find();
    });
  }

  /** After the bank's confirmation, or when a message from Stripe is late. */
  async sync(userId: string) {
    const open = await this.prisma.billingSubscription.findMany({
      where: {
        userId,
        providerSubscriptionId: { not: null },
        status: { notIn: [BillingSubscriptionStatus.CANCELED, BillingSubscriptionStatus.EXPIRED] },
      },
    });
    for (const sub of open) await this.syncFromStripe(sub.providerSubscriptionId!);
    return this.getBillingSummary(userId);
  }

  async cancel(userId: string) {
    const user = await this.findUser(userId);
    return this.inTurn(userId, async () => {
      const sub = await this.getCurrentSubscription(userId);
      if (!sub) throw new NotFoundException("No active subscription");
      if (sub.cancelAtPeriodEnd) return sub;

      if (sub.providerSubscriptionId) {
        await this.stripe.cancelSubscription(sub.providerSubscriptionId, true);
      }

      // Free access without a time left has nothing to run on to.
      const now = new Date();
      const over =
        !isPaidThroughStripe(sub) && (!sub.currentPeriodEnd || sub.currentPeriodEnd <= now);
      const updated = await this.prisma.billingSubscription.update({
        where: { id: sub.id },
        data: {
          cancelAtPeriodEnd: true,
          canceledAt: now,
          ...(over ? { status: BillingSubscriptionStatus.EXPIRED, endedAt: now } : {}),
        },
        include: { plan: true },
      });

      if (over) await this.emailService.sendAccessEnded(user, updated);
      else await this.emailService.sendSubscriptionCancelled(user, updated);
      await this.logEvent(userId, "subscription.cancelled", { subscriptionId: sub.id });
      return updated;
    });
  }

  async resume(userId: string) {
    return this.inTurn(userId, async () => {
      const sub = await this.getCurrentSubscription(userId);
      if (!sub?.cancelAtPeriodEnd) {
        throw new NotFoundException("There is no cancelled plan to continue");
      }

      if (sub.providerSubscriptionId) {
        await this.stripe.resumeSubscription(sub.providerSubscriptionId);
      }

      return this.prisma.billingSubscription.update({
        where: { id: sub.id },
        data: { cancelAtPeriodEnd: false, canceledAt: null },
        include: { plan: true },
      });
    });
  }

  /** Only for plans paid through Stripe: free access can't be turned into a bigger plan here. */
  async changePlan(userId: string, dto: ChangePlanDto) {
    return this.inTurn(userId, async () => {
      const sub = await this.getCurrentSubscription(userId);
      if (!sub) throw new NotFoundException("No active subscription");
      if (!sub.providerSubscriptionId) {
        throw new BadRequestException("Choose a plan on the plans page to start a paid plan.");
      }
      if (sub.cancelAtPeriodEnd) {
        throw new BadRequestException("Your plan is cancelled. Continue it first, then change it.");
      }
      if (sub.status === BillingSubscriptionStatus.PAST_DUE) {
        throw new BadRequestException("Your last payment failed. Please update your card first.");
      }

      const plan = await this.findAvailablePlan(dto.planId);
      const interval = dto.billingInterval ?? sub.billingInterval;
      if (plan.id === sub.planId && interval === sub.billingInterval) {
        throw new BadRequestException("This is already your plan.");
      }
      const price = getPlanPrice(plan, interval);
      if (price <= 0) {
        throw new BadRequestException("To stop paying, cancel your plan instead.");
      }

      const meta = metaOf(sub);
      const inTrial = sub.status === BillingSubscriptionStatus.TRIALING;
      const fits =
        !!sub.coupon && !this.promotionsService.findMismatch(sub.coupon, plan.id, interval);
      const percent = Number(meta.discountPercent ?? 0);
      const creditId = inTrial && typeof meta.creditId === "string" ? meta.creditId : null;
      // A fixed amount was worked out for the old cycle, so it can't move to another one.
      const keepsDiscount = fits && (percent > 0 || interval === sub.billingInterval);
      let discount = 0;
      if (creditId) discount = fits ? calculateDiscountAmount(price, sub.coupon!) : 0;
      else if (keepsDiscount) {
        discount = percent ? roundMoney((price * percent) / 100) : Number(meta.discountAmount ?? 0);
      }

      const priceId = await this.plansService.getStripePriceId(plan.id, interval);
      await this.stripe.changePrice(sub.providerSubscriptionId, priceId, {
        inTrial,
        dropDiscount: !!sub.coupon && !creditId && !keepsDiscount,
      });
      let newCreditId: string | null = null;
      if (creditId) {
        newCreditId = await this.replaceCredit(sub, creditId, discount);
        // The old discount stayed: that is what will be taken off.
        if (newCreditId === creditId) discount = Number(meta.discountAmount ?? 0);
      }
      const updated = await this.prisma.billingSubscription.update({
        where: { id: sub.id },
        data: {
          planId: plan.id,
          billingInterval: interval,
          metadataJson: {
            ...meta,
            originalAmount: price,
            discountAmount: discount,
            finalAmount: roundMoney(price - discount),
            creditId: newCreditId,
          } as Prisma.InputJsonObject,
        },
        include: { plan: true },
      });
      await this.logEvent(userId, "subscription.plan_changed", {
        subscriptionId: sub.id,
        from: sub.planId,
        to: plan.id,
        interval,
      });

      // The change is made; when this read fails, Stripe's message brings the dates later.
      const now = await this.stripe
        .getSubscription(sub.providerSubscriptionId)
        .catch(() => null);
      return now ? this.applySnapshot(sub.id, now) : updated;
    });
  }

  /**
   * The discount waiting for the first charge after a trial, worked out again for the new plan.
   * The plan is changed at Stripe by now, so a failure here keeps the old discount instead of
   * leaving our record on the old plan.
   */
  private async replaceCredit(
    sub: BillingSubscription & { plan: BillingPlan; coupon: BillingCoupon | null },
    creditId: string,
    amount: number
  ): Promise<string | null> {
    let current = creditId;
    try {
      // The new one first, so the discount can't get lost in between.
      const next =
        amount > 0
          ? await this.stripe.creditNextInvoice({
              customerId: sub.providerCustomerId!,
              subscriptionId: sub.providerSubscriptionId!,
              amount,
              currency: sub.plan.currency,
              description: `Promotion ${sub.coupon?.code}`,
            })
          : null;
      if (next) current = next;
      await this.stripe.removeCredit(creditId);
      return next;
    } catch (e: any) {
      this.logger.error(`Could not replace the discount of ${sub.id}: ${e?.message}`);
      return current;
    }
  }

  async updatePaymentMethod(userId: string, paymentMethodId: string) {
    return this.inTurn(userId, async () => {
      const sub = await this.getCurrentSubscription(userId);
      if (!sub?.providerSubscriptionId || !sub.providerCustomerId) {
        throw new BadRequestException("You need a paid plan before you can save a card.");
      }

      const card = await this.stripe.useCard(sub.providerCustomerId, paymentMethodId);
      await this.stripe.setSubscriptionCard(sub.providerSubscriptionId, paymentMethodId);
      const saved = await this.saveCard(userId, paymentMethodId, card);

      if (sub.status === BillingSubscriptionStatus.PAST_DUE) {
        const invoice = (await this.stripe.getSubscription(sub.providerSubscriptionId))?.latestInvoice;
        if (invoice?.status === "open") await this.stripe.payInvoice(invoice.id);
        const now = await this.stripe.getSubscription(sub.providerSubscriptionId);
        if (now) await this.applySnapshot(sub.id, now);
      }
      return saved;
    });
  }

  async getBillingSummary(userId: string) {
    const [subscription, hadPaidPlan, paymentMethod, invoices, payments] = await Promise.all([
      this.getCurrentSubscription(userId),
      this.promotionsService.hadPaidPlan(userId),
      this.prisma.billingPaymentMethod.findFirst({
        where: { userId, isDefault: true, isActive: true },
      }),
      // An open bill of an attempt that was given up is never collected, so it isn't shown.
      this.prisma.billingInvoice.findMany({
        where: {
          userId,
          OR: [
            { status: BillingInvoiceStatus.PAID },
            {
              subscription: {
                status: {
                  in: [
                    BillingSubscriptionStatus.TRIALING,
                    BillingSubscriptionStatus.ACTIVE,
                    BillingSubscriptionStatus.PAST_DUE,
                  ],
                },
              },
            },
          ],
        },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      this.prisma.billingPayment.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
    ]);

    let trialDaysRemaining: number | null = null;
    if (subscription?.status === BillingSubscriptionStatus.TRIALING && subscription.trialEnd) {
      trialDaysRemaining = Math.max(
        0,
        Math.ceil((subscription.trialEnd.getTime() - Date.now()) / 86400000)
      );
    }

    const next = subscription && nextCharge(subscription);
    const promotion = subscription?.coupon ?? null;
    const metadata = subscription ? metaOf(subscription) : {};
    const amountOf = (key: string) => (metadata[key] != null ? Number(metadata[key]) : null);

    return {
      subscription,
      accessKind: subscription ? accessKind(subscription) : null,
      accessEndsAt: subscription ? accessEndsAt(subscription) : null,
      nextCharge: next,
      trialAvailable: !hadPaidPlan,
      paymentMethod,
      invoices,
      payments,
      trialDaysRemaining,
      nextBillingDate: next?.date ?? null,
      amount: next?.amount ?? null,
      managedByStripe: !!subscription && isPaidThroughStripe(subscription),
      features: subscription
        ? parsePlanFeatures(subscription.plan.featuresJson)
        : [],
      promotion: promotion
        ? {
            id: promotion.id,
            code: promotion.code,
            name: promotion.name,
            description: promotion.description,
            type: promotion.type,
            validUntil: promotion.validUntil,
            discountAmount: amountOf("discountAmount"),
            originalAmount: amountOf("originalAmount"),
            finalAmount: amountOf("finalAmount"),
          }
        : null,
    };
  }

  async listAllAdmin() {
    return this.prisma.billingSubscription.findMany({
      include: {
        plan: true,
        user: { select: { id: true, email: true, firstName: true, lastName: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 500,
    });
  }

  async recordPayment(
    userId: string,
    subscriptionId: string | null,
    amount: number,
    currency: string,
    providerPaymentId: string,
    status: BillingPaymentStatus,
    description?: string
  ) {
    return this.prisma.billingPayment.upsert({
      where: { providerPaymentId },
      create: { userId, subscriptionId, amount, currency, status, providerPaymentId, description },
      update: { amount, status },
    });
  }

  async getUserEntitlementsMap(userId: string): Promise<Record<string, unknown>> {
    const sub = await this.getCurrentSubscription(userId);
    const plan = sub?.plan ?? (await this.prisma.billingPlan.findFirst({
      where: { isDefault: true, isActive: true, deletedAt: null },
    }));
    if (!plan) return {};
    const features = parsePlanFeatures(plan.featuresJson);
    return Object.fromEntries(
      features.map((f) => [f.key, { enabled: f.enabled !== false, limit: f.limit }])
    );
  }

  async logEvent(userId: string | null, type: string, payload: Record<string, unknown>) {
    return this.prisma.billingEvent.create({
      data: { userId, type, payload: payload as object },
    });
  }

  async processTrialReminders() {
    const now = Date.now();
    const within = (days: number) => ({
      gte: new Date(now + (days - 1) * 86400000),
      lt: new Date(now + days * 86400000),
    });

    for (const days of [7, 3, 1]) {
      const subs = await this.prisma.billingSubscription.findMany({
        where: {
          status: BillingSubscriptionStatus.TRIALING,
          cancelAtPeriodEnd: false,
          trialEnd: within(days),
        },
        include: { user: true, plan: true },
      });

      for (const sub of subs) {
        await this.emailService.sendTrialReminder(sub.user, sub, days);
      }
    }

    const free = await this.prisma.billingSubscription.findMany({
      where: {
        providerSubscriptionId: null,
        status: { in: ACTIVE_ACCESS_STATUSES },
        currentPeriodEnd: within(3),
      },
      include: { user: true, plan: true },
    });
    for (const sub of free) {
      if (accessEndsAt(sub)) await this.emailService.sendAccessEnding(sub.user, sub);
    }
  }

  /** Marks what is over. The access itself already stops at the exact time, see `hasEnded`. */
  async processExpiredSubscriptions() {
    const now = new Date();
    const due = await this.prisma.billingSubscription.findMany({
      where: { currentPeriodEnd: { lte: now }, status: { in: ACTIVE_ACCESS_STATUSES } },
      include: { user: true, plan: true },
    });

    for (const sub of due) {
      try {
        if (sub.providerSubscriptionId) {
          // Should have been renewed or ended by a message from Stripe: ask. What Stripe doesn't
          // know any more is over.
          const synced = await this.syncFromStripe(sub.providerSubscriptionId);
          if (synced && !hasEnded(synced, now)) continue;
        } else if (!hasEnded(sub, now)) continue;
        const { count } = await this.prisma.billingSubscription.updateMany({
          where: {
            id: sub.id,
            status: { in: ACTIVE_ACCESS_STATUSES },
            currentPeriodEnd: sub.currentPeriodEnd,
          },
          data: { status: BillingSubscriptionStatus.EXPIRED, endedAt: now },
        });
        if (count) await this.emailService.sendAccessEnded(sub.user, sub);
      } catch (err: any) {
        this.logger.error(`Could not check subscription ${sub.id}: ${err?.message}`);
      }
    }
  }
}
