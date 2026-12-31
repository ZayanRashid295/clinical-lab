"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CreditCard, Loader2 } from "lucide-react";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { EmptyState, MUTED, PageHeader, PageShell, Panel, Section } from "@/shared/ui/page";
import { useToast } from "@/shared/ui/use-toast";
import { cn } from "@/shared/utils/cn";
import { useBilling } from "@/hooks/useBilling";
import { ConfirmDialog } from "@/app/components/Launch/FormDialog";
import { getApiErrorMessage } from "@/app/services/base/api-http-error";
import {
  billingService,
  type BillingInvoice,
  type BillingSummary,
} from "@/app/services/billing/billing.service";
import { CardForm } from "./CardForm";
import { formatDay, formatMoney, per, planStatus } from "./billing-format";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";

/** What the plan costs and what happens next, in one or two sentences. */
function describe(summary: BillingSummary): string {
  const sub = summary.subscription;
  if (!sub) return "";
  const end = summary.accessEndsAt ? formatDay(summary.accessEndsAt) : null;
  if (summary.accessKind === "free") {
    return end
      ? `You have access until ${end}. It ends by itself and nothing is charged.`
      : "You have access at no charge, and there is nothing to pay.";
  }
  if (sub.cancelAtPeriodEnd) {
    return `You keep access until ${end ?? "the end of this period"}. Nothing more is charged.`;
  }
  if (sub.status === "PAST_DUE") {
    return "We couldn’t charge your card. Change your card to keep your access.";
  }
  const next = summary.nextCharge;
  if (!next) return `Paid every ${per(sub.billingInterval)}.`;
  const payment = `${formatMoney(next.amount, sub.plan.currency)} on ${formatDay(next.date)}`;
  if (summary.accessKind === "trial") {
    const days = summary.trialDaysRemaining ?? 0;
    return `${days} day${days === 1 ? "" : "s"} left. Your first payment is ${payment}. Cancel before then and you pay nothing.`;
  }
  return `Next payment: ${payment}. Paid every ${per(sub.billingInterval)}.`;
}

const INVOICE_LABELS: Record<string, string> = {
  PAID: "Paid",
  OPEN: "Not paid yet",
  DRAFT: "Being prepared",
  VOID: "Cancelled",
  UNCOLLECTIBLE: "Not paid",
};

function InvoiceRow({ invoice }: { invoice: BillingInvoice }) {
  const isFree = Number(invoice.amount) === 0;
  return (
    <li className="flex items-center justify-between gap-4 px-5 py-3.5 text-sm">
      <div className="min-w-0">
        <p className="font-medium">{formatDay(invoice.paidAt ?? invoice.createdAt)}</p>
        <p className={cn("break-all text-xs", MUTED)}>{invoice.invoiceNumber}</p>
      </div>
      <div className="shrink-0 text-right">
        <p className="font-medium tabular-nums">{formatMoney(invoice.amount, invoice.currency)}</p>
        <p className={cn("text-xs", MUTED)}>
          {isFree ? "Free" : INVOICE_LABELS[invoice.status] ?? "Being checked"}
        </p>
      </div>
    </li>
  );
}

export default function BillingPage() {
  const { summary, loading, error, refresh } = useBilling();
  const { toast } = useToast();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [changingCard, setChangingCard] = useState(false);
  const [resuming, setResuming] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const checked = useRef(false);
  useAutoRefresh(() => refresh(true), { every: 60_000, enabled: !confirmCancel && !changingCard && !resuming });

  const sub = summary?.subscription ?? null;
  const paid = !!summary?.managedByStripe;
  const pastDue = paid && sub?.status === "PAST_DUE";
  const end = summary?.accessEndsAt ? formatDay(summary.accessEndsAt) : null;

  // A payment that should have happened but isn't known here yet: ask Stripe once.
  const late = !!summary?.nextCharge && new Date(summary.nextCharge.date) < new Date();
  useEffect(() => {
    if (!late || checked.current) return;
    checked.current = true;
    void billingService.sync().then(() => refresh(), () => undefined);
  }, [late, refresh]);

  const cancel = async () => {
    await billingService.cancel();
    setConfirmCancel(false);
    toast({ title: "Your plan is cancelled" });
    await refresh();
  };

  const resume = async () => {
    setResuming(true);
    setActionError(null);
    try {
      await billingService.resume();
      toast({ title: "Your plan goes on" });
      await refresh();
    } catch (err: unknown) {
      setActionError(getApiErrorMessage(err, "That didn’t work. Please try again."));
    } finally {
      setResuming(false);
    }
  };

  const changeCard = async (paymentMethodId: string) => {
    try {
      await billingService.updatePaymentMethod(paymentMethodId);
    } catch (err: unknown) {
      // The card can be saved although the open payment failed.
      void refresh();
      throw err;
    }
    setChangingCard(false);
    toast({ title: "Your card is changed" });
    await refresh();
  };

  const status = summary && planStatus(summary);
  const card = summary?.paymentMethod;

  return (
    <PageShell width="narrow">
      <PageHeader
        icon={CreditCard}
        title="My subscription"
        description="Your plan, your card and your payments."
      />

      {error && (
        <EmptyState
          className="mb-8"
          icon={AlertTriangle}
          title="Couldn’t load your subscription"
          description={error}
          action={
            <Button onClick={() => void refresh()} disabled={loading}>
              Try again
            </Button>
          }
        />
      )}

      {!summary && !error && (
        <div role="status" className={cn("flex items-center gap-2 py-16 text-sm", MUTED)}>
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading your subscription…
        </div>
      )}

      {summary && !error && (
        <>
          <Section title="Your plan">
            {sub && status ? (
              <Panel>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <p className="text-xl font-semibold tracking-tight">{sub.plan.name}</p>
                  <Badge variant={status.variant}>{status.label}</Badge>
                </div>
                <p className={cn("mt-1.5 text-sm", MUTED)}>{describe(summary)}</p>
                {summary.promotion && (
                  <p className={cn("mt-1 text-sm", MUTED)}>
                    Promotion code: <span className="font-medium">{summary.promotion.code}</span>
                  </p>
                )}
                <div className="mt-4 flex flex-wrap gap-2">
                  {paid && sub.cancelAtPeriodEnd ? (
                    <Button onClick={() => void resume()} disabled={resuming}>
                      {resuming && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
                      Continue my plan
                    </Button>
                  ) : pastDue ? (
                    !changingCard && (
                      <Button onClick={() => setChangingCard(true)}>Change card</Button>
                    )
                  ) : (
                    <Button asChild variant={paid ? "outline" : "default"}>
                      <Link href="/pricing">{paid ? "Change plan" : "See paid plans"}</Link>
                    </Button>
                  )}
                  {paid && !sub.cancelAtPeriodEnd && (
                    <Button variant="outline" onClick={() => setConfirmCancel(true)}>
                      Cancel plan
                    </Button>
                  )}
                </div>
                {actionError && (
                  <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">
                    {actionError}
                  </p>
                )}
              </Panel>
            ) : (
              <EmptyState
                icon={CreditCard}
                title="You don’t have a plan yet"
                description="Choose a plan to practise with the question bank. Your results stay saved either way."
                action={
                  <Button asChild>
                    <Link href="/pricing">See plans</Link>
                  </Button>
                }
              />
            )}
          </Section>

          {paid && (
            <Section title="Your card">
              <Panel>
                {changingCard ? (
                  <CardForm
                    submitLabel="Use this card"
                    note="Your next payments are taken from this card."
                    onCancel={() => setChangingCard(false)}
                    onCard={changeCard}
                  />
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm">
                      {card?.cardLast4 ? (
                        <>
                          <span className="font-medium capitalize">{card.cardBrand ?? "Card"}</span>{" "}
                          ending in {card.cardLast4}
                          {card.cardExpMonth && card.cardExpYear && (
                            <span className={MUTED}>
                              , valid until {String(card.cardExpMonth).padStart(2, "0")}/
                              {card.cardExpYear}
                            </span>
                          )}
                        </>
                      ) : (
                        <span className={MUTED}>No card saved</span>
                      )}
                    </p>
                    <Button variant="outline" size="sm" onClick={() => setChangingCard(true)}>
                      {card ? "Change card" : "Add a card"}
                    </Button>
                  </div>
                )}
              </Panel>
            </Section>
          )}

          <Section title="Payments">
            {summary.invoices.length ? (
              <Panel padded={false}>
                <ul className="divide-y divide-[color:var(--app-border)]">
                  {summary.invoices.map((invoice) => (
                    <InvoiceRow key={invoice.id} invoice={invoice} />
                  ))}
                </ul>
              </Panel>
            ) : (
              <Panel>
                <p className={cn("text-sm", MUTED)}>No payments yet.</p>
              </Panel>
            )}
          </Section>
        </>
      )}

      {confirmCancel && (
        <ConfirmDialog
          heading="Cancel your plan?"
          description={`Nothing more is charged. You keep access until ${
            end ?? (sub?.currentPeriodEnd ? formatDay(sub.currentPeriodEnd) : "the end of this period")
          }, and you can change your mind until then.`}
          confirmLabel="Cancel plan"
          cancelLabel="Keep my plan"
          onConfirm={cancel}
          onClose={() => setConfirmCancel(false)}
        />
      )}
    </PageShell>
  );
}
