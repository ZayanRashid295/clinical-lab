"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { AlertTriangle, Check, CreditCard, Loader2 } from "lucide-react";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { EmptyState, MUTED, PageHeader, PageShell, SURFACE } from "@/shared/ui/page";
import { useToast } from "@/shared/ui/use-toast";
import { cn } from "@/shared/utils/cn";
import { authService } from "@/shared/services/auth.service";
import { useBilling, useBillingPlans } from "@/hooks/useBilling";
import { ConfirmDialog } from "@/app/components/Launch/FormDialog";
import { isVisiblePlanFeature } from "@/app/config/features";
import {
  billingService,
  type BillingInterval,
  type BillingPlan,
  type BillingSummary,
} from "@/app/services/billing/billing.service";
import { Checkout } from "./Checkout";
import { formatDay, formatMoney, INTERVAL_LABELS, per, planPrice } from "./billing-format";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";

function PlanCard({
  plan,
  interval,
  summary,
  onChoose,
}: {
  plan: BillingPlan;
  interval: BillingInterval;
  /** Null for visitors. */
  summary: BillingSummary | null;
  onChoose: () => void;
}) {
  const sub = summary?.subscription ?? null;
  const paid = !!summary?.managedByStripe;
  const isMine = sub?.plan.id === plan.id;
  const isExactly = isMine && paid && sub?.billingInterval === interval;
  const features = (Array.isArray(plan.featuresJson) ? plan.featuresJson : []).filter(
    (f) => f.enabled !== false && isVisiblePlanFeature(f)
  );
  const trial = plan.trialEnabled && plan.trialDurationDays > 0 && summary?.trialAvailable !== false;

  let label = trial ? "Start free trial" : "Choose this plan";
  if (paid) label = isMine ? `Switch to ${INTERVAL_LABELS[interval].toLowerCase()}` : "Switch to this plan";
  if (isExactly) label = "Your plan";

  return (
    <div
      className={cn(
        SURFACE,
        "flex flex-col p-5",
        (sub ? isMine : plan.isPopular) && "border-[color:var(--color-primary-500)]"
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{plan.name}</h2>
        {isMine ? (
          <Badge>{paid ? "Your plan" : "Your free access"}</Badge>
        ) : (
          plan.isPopular && <Badge variant="secondary">Most popular</Badge>
        )}
      </div>
      {plan.description && <p className={cn("mt-1 text-sm", MUTED)}>{plan.description}</p>}
      <p className="mt-4 text-3xl font-semibold tracking-tight tabular-nums">
        {formatMoney(planPrice(plan, interval), plan.currency)}
        <span className={cn("ml-1 text-sm font-normal tracking-normal", MUTED)}>
          per {per(interval)}
        </span>
      </p>
      {trial && !paid && (
        <p className="mt-1 text-sm text-emerald-700 dark:text-emerald-400">
          {plan.trialDurationDays} days free first
        </p>
      )}
      <ul className="mb-6 mt-5 flex-1 space-y-2">
        {features.map((f) => (
          <li key={f.key} className="flex items-start gap-2 text-sm">
            <Check
              className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--color-primary-600)] dark:text-[color:var(--color-primary-400)]"
              aria-hidden
            />
            {f.name}
          </li>
        ))}
      </ul>
      <Button
        className="w-full"
        variant={plan.isPopular && !isExactly ? "default" : "outline"}
        disabled={isExactly || (paid && (!!sub?.cancelAtPeriodEnd || sub?.status === "PAST_DUE"))}
        onClick={onChoose}
        aria-label={`${label}: ${plan.name}`}
      >
        {label}
      </Button>
    </div>
  );
}

export default function PricingPage() {
  const router = useRouter();
  const { toast } = useToast();
  const signedIn = authService.isAuthenticated();
  const { plans, loading: plansLoading, error: plansError, reload } = useBillingPlans();
  const { summary, loading, error: billingError, refresh } = useBilling(signedIn);
  useAutoRefresh(() => Promise.all([reload(true), signedIn && refresh(true)]), { every: 60_000 });
  const [chosenInterval, setChosenInterval] = useState<BillingInterval | null>(null);
  const [switchTo, setSwitchTo] = useState<BillingPlan | null>(null);

  const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const asked = one(router.query.interval);
  const interval: BillingInterval =
    chosenInterval ??
    (asked === "YEARLY" || asked === "MONTHLY" ? asked : null) ??
    (summary?.managedByStripe ? summary.subscription?.billingInterval : null) ??
    "MONTHLY";

  const visible = plans.filter((p) => p.isPublic && Number(p.monthlyPrice) > 0);
  const sub = summary?.subscription ?? null;
  const paid = !!summary?.managedByStripe;
  const planId = one(router.query.planId);
  const checkoutPlan =
    signedIn && summary && !paid ? visible.find((p) => p.id === planId) : undefined;
  const error = plansError ?? (signedIn ? billingError : null);
  const waiting = plansLoading || (signedIn && !summary && loading);

  const choose = (plan: BillingPlan) => {
    if (!signedIn) void router.push("/auth");
    else if (paid) setSwitchTo(plan);
    else {
      setChosenInterval(interval);
      void router.push({ pathname: "/pricing", query: { planId: plan.id } });
    }
  };

  const switchPlan = async (plan: BillingPlan) => {
    await billingService.changePlan(plan.id, interval);
    setSwitchTo(null);
    toast({ title: `Your plan is now ${plan.name}` });
    void router.push("/billing");
  };

  if (checkoutPlan) {
    return (
      <PageShell>
        <Checkout
          key={checkoutPlan.id}
          plan={checkoutPlan}
          interval={interval}
          onIntervalChange={setChosenInterval}
          initialCode={one(router.query.promo)}
          freePlan={summary?.accessKind === "free" ? sub?.plan.name : undefined}
          onBack={() => void router.push("/pricing")}
        />
      </PageShell>
    );
  }

  return (
    <PageShell>
      <PageHeader
        icon={CreditCard}
        title="Plans"
        description="Choose what you need. You can cancel at any time."
        actions={
          <div role="group" aria-label="Pay" className="flex gap-1">
            {(Object.keys(INTERVAL_LABELS) as BillingInterval[]).map((option) => (
              <Button
                key={option}
                size="sm"
                variant={interval === option ? "default" : "outline"}
                aria-pressed={interval === option}
                onClick={() => setChosenInterval(option)}
              >
                {INTERVAL_LABELS[option]}
              </Button>
            ))}
          </div>
        }
      />

      {error ? (
        <EmptyState
          icon={AlertTriangle}
          title="Couldn’t load the plans"
          description={error}
          action={
            <Button
              onClick={() => {
                void reload();
                if (signedIn) void refresh();
              }}
            >
              Try again
            </Button>
          }
        />
      ) : waiting ? (
        <div role="status" className={cn("flex items-center gap-2 py-16 text-sm", MUTED)}>
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading the plans…
        </div>
      ) : visible.length === 0 ? (
        <EmptyState icon={CreditCard} title="No plans on offer right now" />
      ) : (
        <>
          {paid && !sub?.cancelAtPeriodEnd && sub?.status === "PAST_DUE" && (
            <p className={cn(SURFACE, "mb-5 px-4 py-3 text-sm")}>
              Your last payment failed. To switch plans, change your card first under{" "}
              <Link href="/billing" className="font-medium underline underline-offset-2">
                My subscription
              </Link>
              .
            </p>
          )}
          {paid && sub?.cancelAtPeriodEnd && (
            <p className={cn(SURFACE, "mb-5 px-4 py-3 text-sm")}>
              Your {sub.plan.name} plan is cancelled
              {summary?.accessEndsAt && ` and ends on ${formatDay(summary.accessEndsAt)}`}. To switch
              plans, continue it first under{" "}
              <Link href="/billing" className="font-medium underline underline-offset-2">
                My subscription
              </Link>
              .
            </p>
          )}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {visible.map((plan) => (
              <PlanCard
                key={plan.id}
                plan={plan}
                interval={interval}
                summary={summary}
                onChoose={() => choose(plan)}
              />
            ))}
          </div>
        </>
      )}

      {switchTo && (
        <ConfirmDialog
          heading={`Switch to ${switchTo.name}?`}
          description={`${switchTo.name} costs ${formatMoney(planPrice(switchTo, interval), switchTo.currency)} per ${per(interval)}. ${
            summary?.accessKind === "trial"
              ? "Your free trial goes on, and nothing is charged now."
              : "If it costs more than your plan, the difference for the rest of this period is charged to your card now. If it costs less, the difference is taken off your next payments."
          }${
            summary?.promotion
              ? ` Your code ${summary.promotion.code} only goes on if it is valid for this plan.`
              : ""
          }`}
          confirmLabel="Switch plan"
          cancelLabel="Keep my plan"
          destructive={false}
          onConfirm={() => switchPlan(switchTo)}
          onClose={() => setSwitchTo(null)}
        />
      )}
    </PageShell>
  );
}
