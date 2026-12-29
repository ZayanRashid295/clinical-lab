"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import type { Stripe } from "@stripe/stripe-js";
import { ArrowLeft, Check, Loader2, X } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { MUTED, PageHeader, Panel } from "@/shared/ui/page";
import { useToast } from "@/shared/ui/use-toast";
import { cn } from "@/shared/utils/cn";
import { Choice } from "@/app/components/Launch/FormDialog";
import { getApiErrorMessage } from "@/app/services/base/api-http-error";
import {
  billingService,
  type BillingInterval,
  type BillingPlan,
  type PromotionQuote,
} from "@/app/services/billing/billing.service";
import { CardForm } from "./CardForm";
import { formatDay, formatMoney, INTERVAL_LABELS, per } from "./billing-format";

function Line({ label, amount, strong }: { label: string; amount: string; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-4 text-sm", strong && "text-base font-semibold")}>
      <span>{label}</span>
      <span className="tabular-nums">{amount}</span>
    </div>
  );
}

/** What happens after today, in words. */
function whatHappensNext(quote: PromotionQuote): string {
  const money = (amount: number) => formatMoney(amount, quote.currency);
  const cycle = per(quote.billingInterval);
  if (!quote.requiresPayment) {
    return quote.accessEndsAt
      ? `Free until ${formatDay(quote.accessEndsAt)}. It ends by itself: no card is needed and nothing is charged.`
      : "Free of charge. No card is needed.";
  }
  const regular = money(quote.originalAmount);
  let later = `${regular} every ${cycle}`;
  if (quote.discount?.duration === "forever") later = `${money(quote.finalAmount)} every ${cycle}`;
  if (quote.discount?.duration === "repeating") {
    const months = quote.discount.months ?? 1;
    later = `${money(quote.finalAmount)} every ${cycle} for ${months} month${months === 1 ? "" : "s"}, then ${regular}`;
  }
  if (quote.trialDays) {
    const start = formatDay(new Date(Date.now() + quote.trialDays * 86400000));
    const first = money(quote.finalAmount);
    const charges =
      quote.discount?.duration === "once"
        ? `your card is charged ${first}, after that ${later}`
        : `the payments start: ${later}`;
    return `${quote.trialDays} days free. On ${start} ${charges}, until you cancel. Cancel before then and you pay nothing.`;
  }
  return `After that ${later}, until you cancel.`;
}

export function Checkout({
  plan,
  interval,
  onIntervalChange,
  initialCode,
  freePlan,
  onBack,
}: {
  plan: BillingPlan;
  interval: BillingInterval;
  onIntervalChange: (interval: BillingInterval) => void;
  initialCode?: string;
  /** The plan this person can use for free now. */
  freePlan?: string;
  onBack: () => void;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [codeInput, setCodeInput] = useState(initialCode ?? "");
  const [code, setCode] = useState(initialCode?.trim() ?? "");
  const [codeError, setCodeError] = useState<string | null>(null);
  const [quote, setQuote] = useState<PromotionQuote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const request = useRef(0);

  const loadQuote = useCallback(async () => {
    const mine = ++request.current;
    setLoading(true);
    setError(null);
    try {
      const result = await billingService.getPromotionQuote(plan.id, interval, code || undefined);
      if (mine !== request.current) return;
      setQuote(result);
      setCodeError(result.error ?? null);
    } catch (err: unknown) {
      if (mine !== request.current) return;
      setQuote(null);
      setError(getApiErrorMessage(err, "Please try again."));
    } finally {
      if (mine === request.current) setLoading(false);
    }
  }, [plan.id, interval, code]);

  useEffect(() => {
    void loadQuote();
  }, [loadQuote]);

  const applied = quote?.promotion?.code;
  const typed = codeInput.trim().toUpperCase();
  const problem =
    typed && typed !== applied ? "Apply your promotion code first, or clear the field." : null;

  const done = (title: string) => {
    toast({ title });
    void router.push("/billing");
  };

  const subscribe = (paymentMethodId?: string) =>
    billingService.subscribe(plan.id, interval, {
      paymentMethodId,
      promotionCode: applied,
      expectedAmount: quote?.finalAmount,
    });

  /** The price moved while the page was open: show the new one. */
  const refreshed = <T,>(action: Promise<T>) =>
    action.catch((err: unknown) => {
      if ((err as { status?: number })?.status === 409) void loadQuote();
      throw err;
    });

  const pay = async (paymentMethodId: string, stripe: Stripe) => {
    const result = await refreshed(subscribe(paymentMethodId));
    if (result.requiresAction && result.clientSecret) {
      const { error: bankError } = await stripe.confirmCardPayment(result.clientSecret);
      if (bankError) {
        throw new Error(bankError.message ?? "Your bank didn’t confirm the payment.");
      }
      const summary = await billingService.sync();
      if (!summary.managedByStripe) {
        done("Your payment is being processed");
        return;
      }
    }
    done(quote?.trialDays ? "Your free trial has started" : `${plan.name} is active`);
  };

  const startFree = async () => {
    if (starting) return;
    if (problem) {
      setCodeError(problem);
      return;
    }
    setStarting(true);
    setError(null);
    try {
      await refreshed(subscribe());
      done(`${plan.name} is active`);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, "That didn’t work. Please try again."));
      setStarting(false);
    }
  };

  const applyCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (typed === code.toUpperCase()) void loadQuote();
    else setCode(typed);
  };

  const removeCode = () => {
    setCodeInput("");
    setCode("");
    setCodeError(null);
  };

  const money = (amount: number) => formatMoney(amount, quote?.currency);

  return (
    <div className="mx-auto max-w-xl">
      <Button variant="ghost" size="sm" onClick={onBack} className="-ml-3 mb-3">
        <ArrowLeft className="mr-1.5 h-4 w-4" aria-hidden /> All plans
      </Button>
      <PageHeader title={plan.name} description={plan.description} className="mb-5 lg:mb-6" />

      <Panel className="space-y-5">
        <Choice
          legend="Pay"
          labels={INTERVAL_LABELS}
          value={interval}
          onChange={onIntervalChange}
        />

        <form onSubmit={applyCode} noValidate className="space-y-1.5">
          <Label htmlFor="promotion-code">Promotion code (optional)</Label>
          <div className="flex gap-2">
            <Input
              id="promotion-code"
              value={codeInput}
              maxLength={60}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              onChange={(e) => {
                setCodeInput(e.target.value.toUpperCase());
                setCodeError(null);
              }}
              aria-invalid={!!codeError}
              aria-describedby={codeError || applied ? "promotion-note" : undefined}
            />
            {applied && typed === applied ? (
              <Button type="button" variant="outline" onClick={removeCode} disabled={loading}>
                <X className="mr-1.5 h-4 w-4" aria-hidden /> Remove
              </Button>
            ) : (
              <Button type="submit" variant="outline" disabled={loading || !typed}>
                Apply
              </Button>
            )}
          </div>
          {codeError ? (
            <p id="promotion-note" role="alert" className="text-sm text-red-600 dark:text-red-400">
              {codeError}
            </p>
          ) : (
            applied && (
              <p
                id="promotion-note"
                className="flex items-center gap-1.5 text-sm text-emerald-700 dark:text-emerald-400"
              >
                <Check className="h-4 w-4" aria-hidden /> {applied} is applied
              </p>
            )
          )}
        </form>

        {quote && (
          <div
            aria-live="polite"
            className={cn(
              "space-y-2 border-t border-[color:var(--app-border)] pt-4",
              loading && "opacity-50"
            )}
          >
            <Line
              label={`${plan.name}, per ${per(quote.billingInterval)}`}
              amount={money(quote.originalAmount)}
            />
            {quote.promotion && quote.discountAmount > 0 && (
              <Line label={quote.promotion.code} amount={`−${money(quote.discountAmount)}`} />
            )}
            <Line label="Due today" amount={money(quote.dueToday)} strong />
            <p className={cn("text-sm", MUTED)}>{whatHappensNext(quote)}</p>
            {freePlan && (
              <p className={cn("text-sm", MUTED)}>This replaces your free access to {freePlan}.</p>
            )}
          </div>
        )}

        {loading && !quote && (
          <p role="status" className={cn("flex items-center gap-2 text-sm", MUTED)}>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Working out the price…
          </p>
        )}

        {error && (
          <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
            <span className="text-red-600 dark:text-red-400">{error}</span>
            {!quote && (
              <Button size="sm" variant="outline" onClick={() => void loadQuote()}>
                Try again
              </Button>
            )}
          </div>
        )}

        {quote &&
          (quote.requiresPayment ? (
            <CardForm
              submitLabel={quote.trialDays ? "Start free trial" : `Pay ${money(quote.dueToday)}`}
              problem={problem ?? (loading ? "The price is being updated. Please try again." : null)}
              note="Your card number goes straight to our payment service, Stripe. We never see it."
              onCard={pay}
            />
          ) : (
            <Button onClick={() => void startFree()} disabled={starting || loading}>
              {starting && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
              Start free access
            </Button>
          ))}
      </Panel>
    </div>
  );
}
