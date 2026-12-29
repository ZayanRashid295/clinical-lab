import {
  BillingInterval,
  BillingPromotionType,
  BillingSubscriptionStatus,
} from "@prisma/client";
import { getPlanPrice, roundMoney } from "./promotions/promotion-pricing.util";

const DAY = 86400000;

type Subscription = {
  status: BillingSubscriptionStatus;
  billingInterval: BillingInterval;
  providerSubscriptionId: string | null;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: Date | null;
  trialEnd: Date | null;
  metadataJson: unknown;
  createdAt: Date;
};

type Promotion = {
  type: BillingPromotionType;
  durationMonths: number | null;
  durationCycles: number | null;
};

export type AccessKind = "trial" | "paid" | "free";

export function metaOf(sub: { metadataJson: unknown }): Record<string, unknown> {
  return (sub.metadataJson ?? {}) as Record<string, unknown>;
}

export function isPaidThroughStripe(sub: { providerSubscriptionId: string | null }): boolean {
  return !!sub.providerSubscriptionId;
}

export function accessKind(sub: Subscription): AccessKind {
  if (!isPaidThroughStripe(sub)) return "free";
  return sub.status === BillingSubscriptionStatus.TRIALING ? "trial" : "paid";
}

/**
 * When the access stops, or null when it goes on. Free access given before this rule existed has
 * no `endsAtPeriodEnd` and stays until it is cancelled.
 */
export function accessEndsAt(sub: Subscription): Date | null {
  const ends =
    sub.cancelAtPeriodEnd || (!isPaidThroughStripe(sub) && metaOf(sub).endsAtPeriodEnd === true);
  return ends ? sub.currentPeriodEnd : null;
}

export function hasEnded(sub: Subscription, now = new Date()): boolean {
  const end = accessEndsAt(sub);
  if (!end) return false;
  // Stripe tells us itself when a subscription is over; the extra day covers a late message.
  return end.getTime() + (isPaidThroughStripe(sub) ? DAY : 0) <= now.getTime();
}

/** Whether a paid plan or a trial really started: a first payment that failed doesn't count. */
export function wasActivated(sub: { providerSubscriptionId: string | null; metadataJson: unknown }) {
  return isPaidThroughStripe(sub) && metaOf(sub).activated === true;
}

export function addMonths(from: Date, months: number): Date {
  const date = new Date(from);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return date;
}

export const monthsIn = (interval: BillingInterval) => (interval === BillingInterval.YEARLY ? 12 : 1);

/** For how long a promotion counts: the first cycle only, a number of months, or always. */
export function discountDuration(
  promotion: Promotion,
  interval: BillingInterval
): { duration: "once" | "repeating" | "forever"; months?: number } {
  if (promotion.type === BillingPromotionType.LIFETIME_PERCENTAGE) return { duration: "forever" };
  if (promotion.type === BillingPromotionType.MULTI_CYCLE_PERCENTAGE) {
    const months =
      promotion.durationMonths ?? (promotion.durationCycles ?? 1) * monthsIn(interval);
    return { duration: "repeating", months };
  }
  return { duration: "once" };
}

/** When access that costs nothing stops; null when it goes on for good. */
export function freeAccessEnd(
  promotion: Promotion | null,
  interval: BillingInterval,
  now = new Date()
): Date | null {
  if (!promotion) return null; // the plan itself is free
  const { duration, months } = discountDuration(promotion, interval);
  if (duration === "forever") return null;
  return addMonths(now, months ?? monthsIn(interval));
}

/** The next charge as far as it can be known here, for the subscription page. */
export function nextCharge(
  sub: Subscription & {
    plan: { monthlyPrice: unknown; yearlyPrice: unknown };
    coupon?: Promotion | null;
  }
): { date: Date; amount: number } | null {
  if (!isPaidThroughStripe(sub) || sub.cancelAtPeriodEnd) return null;
  const inTrial = sub.status === BillingSubscriptionStatus.TRIALING;
  const date = (inTrial && sub.trialEnd) || sub.currentPeriodEnd;
  if (!date) return null;
  // Someone who already pays keeps the price they started with.
  const price = Number(metaOf(sub).originalAmount ?? getPlanPrice(sub.plan, sub.billingInterval));
  let discount = 0;
  if (sub.coupon) {
    const { duration, months } = discountDuration(sub.coupon, sub.billingInterval);
    const counts =
      duration === "forever" ||
      (duration === "once" && inTrial) ||
      (duration === "repeating" && date < addMonths(sub.createdAt, months ?? 1));
    // The amount given at Stripe, kept up to date when the plan changes.
    if (counts) discount = Math.min(price, Number(metaOf(sub).discountAmount ?? 0));
  }
  return { date, amount: roundMoney(price - discount) };
}
