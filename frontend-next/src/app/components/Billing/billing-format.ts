import type {
  BillingInterval,
  BillingPlan,
  BillingSummary,
} from "@/app/services/billing/billing.service";

export const INTERVAL_LABELS: Record<BillingInterval, string> = {
  MONTHLY: "Monthly",
  YEARLY: "Yearly",
};

export const per = (interval: BillingInterval) => (interval === "YEARLY" ? "year" : "month");

export function formatMoney(amount: number | string, currency = "USD"): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(Number(amount));
}

export function formatDay(date: string | Date): string {
  return new Date(date).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function planPrice(plan: BillingPlan, interval: BillingInterval): number {
  return Number(interval === "YEARLY" ? plan.yearlyPrice : plan.monthlyPrice);
}

/** The state of someone's plan in plain words. */
export function planStatus(summary: BillingSummary): {
  label: string;
  variant: "default" | "secondary" | "destructive" | "outline";
} {
  const sub = summary.subscription;
  if (sub?.cancelAtPeriodEnd) return { label: "Cancelled", variant: "outline" };
  if (sub?.status === "PAST_DUE") return { label: "Payment failed", variant: "destructive" };
  if (summary.accessKind === "free") return { label: "Free access", variant: "secondary" };
  if (summary.accessKind === "trial") return { label: "Free trial", variant: "secondary" };
  return { label: "Active", variant: "default" };
}
