import { BillingInterval, BillingPromotionType, BillingSubscriptionStatus } from "@prisma/client";
import { accessEndsAt, addMonths, freeAccessEnd, hasEnded, nextCharge } from "./subscription-access.util";

const DAY = 86400000;
const now = new Date("2026-12-29T12:00:00Z");
const at = (days: number) => new Date(now.getTime() + days * DAY);

const sub = (more: object = {}) => ({
  status: BillingSubscriptionStatus.ACTIVE,
  billingInterval: BillingInterval.MONTHLY,
  providerSubscriptionId: null as string | null,
  cancelAtPeriodEnd: false,
  currentPeriodEnd: at(-1) as Date | null,
  trialEnd: null as Date | null,
  metadataJson: {} as unknown,
  createdAt: at(-31),
  ...more,
});

const promotion = (type: BillingPromotionType, more: object = {}) => ({
  type,
  durationMonths: null,
  durationCycles: null,
  ...more,
});

describe("Subscription access", () => {
  it("keeps free access given before it had an end", () => {
    expect(accessEndsAt(sub())).toBeNull();
    expect(hasEnded(sub(), now)).toBe(false);
  });

  it("ends new free access at its exact time", () => {
    const free = { metadataJson: { endsAtPeriodEnd: true } };
    expect(hasEnded(sub(free), now)).toBe(true);
    expect(hasEnded(sub({ ...free, currentPeriodEnd: at(1) }), now)).toBe(false);
  });

  it("leaves a cancelled paid plan a day for a late message from Stripe", () => {
    const paid = { providerSubscriptionId: "sub_1", cancelAtPeriodEnd: true };
    expect(hasEnded(sub({ ...paid, currentPeriodEnd: at(-0.5) }), now)).toBe(false);
    expect(hasEnded(sub({ ...paid, currentPeriodEnd: at(-1.5) }), now)).toBe(true);
    expect(hasEnded(sub({ providerSubscriptionId: "sub_1" }), now)).toBe(false);
  });

  it("gives free access for as long as the promotion counts", () => {
    const end = (type: BillingPromotionType, interval: BillingInterval, more = {}) =>
      freeAccessEnd(promotion(type, more), interval, now)?.toISOString().slice(0, 10) ?? null;
    expect(end("PERCENTAGE", "MONTHLY")).toBe("2027-01-29");
    expect(end("PERCENTAGE", "YEARLY")).toBe("2027-12-29");
    expect(end("MULTI_CYCLE_PERCENTAGE", "MONTHLY", { durationCycles: 3 })).toBe("2027-03-29");
    expect(end("LIFETIME_PERCENTAGE", "MONTHLY")).toBeNull();
    expect(freeAccessEnd(null, "MONTHLY", now)).toBeNull();
  });

  it("stays in the right month", () => {
    expect(addMonths(new Date("2027-01-31T00:00:00Z"), 1).toISOString().slice(0, 10)).toBe("2027-02-28");
  });

  it("knows the next charge", () => {
    const plan = { monthlyPrice: 45, yearlyPrice: 450 };
    const paid = {
      providerSubscriptionId: "sub_1",
      currentPeriodEnd: at(10),
      metadataJson: { originalAmount: 40, discountAmount: 20 },
      plan,
    };
    const next = (more = {}) => nextCharge({ ...sub(), ...paid, ...more })?.amount ?? null;
    expect(next()).toBe(40);
    expect(next({ coupon: promotion("PERCENTAGE") })).toBe(40);
    expect(next({ coupon: promotion("PERCENTAGE"), status: "TRIALING", trialEnd: at(3) })).toBe(20);
    expect(next({ coupon: promotion("LIFETIME_PERCENTAGE") })).toBe(20);
    expect(next({ coupon: promotion("MULTI_CYCLE_PERCENTAGE", { durationMonths: 3 }) })).toBe(20);
    expect(next({ coupon: promotion("MULTI_CYCLE_PERCENTAGE", { durationMonths: 1 }) })).toBe(40);
    expect(next({ cancelAtPeriodEnd: true })).toBeNull();
    expect(next({ providerSubscriptionId: null })).toBeNull();
  });
});
