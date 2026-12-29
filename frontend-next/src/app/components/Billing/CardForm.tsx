"use client";

import React, { useEffect, useState } from "react";
import type { Stripe, StripeCardElementOptions } from "@stripe/stripe-js";
// The plain package would load Stripe on every page that knows this file.
import { loadStripe } from "@stripe/stripe-js/pure";
import { CardElement, Elements, useElements, useStripe } from "@stripe/react-stripe-js";
import { Loader2 } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { MUTED } from "@/shared/ui/page";
import { cn } from "@/shared/utils/cn";
import { getApiErrorMessage } from "@/app/services/base/api-http-error";
import { billingService } from "@/app/services/billing/billing.service";

const KEY = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || "";

let stripePromise: Promise<Stripe | null> | null = null;

/** Stripe is only loaded where a card is really entered, and again after a failed try. */
function getStripe(): Promise<Stripe | null> {
  stripePromise ??= loadStripe(KEY).catch(() => {
    stripePromise = null;
    return null;
  });
  return stripePromise;
}

/** The card field lives in Stripe's own frame, which can't read our colours by name. */
function cardStyle(): StripeCardElementOptions {
  const css = getComputedStyle(document.documentElement);
  const color = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  return {
    style: {
      base: {
        fontSize: "16px",
        color: color("--app-text", "#111827"),
        iconColor: color("--app-muted", "#6b7280"),
        "::placeholder": { color: color("--app-muted", "#6b7280") },
      },
    },
  };
}

type Props = {
  submitLabel: string;
  /** Said under the card field. */
  note?: React.ReactNode;
  /** What still has to be put right before paying, if anything. */
  problem?: string | null;
  onCancel?: () => void;
  /** Gets the checked card, and Stripe for a bank confirmation. */
  onCard: (paymentMethodId: string, stripe: Stripe) => Promise<void>;
};

function Form({ submitLabel, note, problem, onCancel, onCard }: Props) {
  const stripe = useStripe();
  const elements = useElements();
  const [options] = useState(cardStyle);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showProblem, setShowProblem] = useState(false);
  const shownError = showProblem && problem ? problem : error;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const card = elements?.getElement(CardElement);
    if (busy || !stripe || !card) return;
    setError(null);
    setShowProblem(!!problem);
    if (problem) return;
    setBusy(true);
    try {
      const { clientSecret } = await billingService.createSetupIntent();
      const { error: cardError, setupIntent } = await stripe.confirmCardSetup(clientSecret, {
        payment_method: { card },
      });
      if (cardError) {
        setError(cardError.message ?? "Your card couldn’t be checked. Please try again.");
        return;
      }
      const method = setupIntent.payment_method;
      const id = typeof method === "string" ? method : method?.id;
      if (!id) throw new Error("No card returned");
      await onCard(id, stripe);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, "That didn’t work. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="space-y-1.5">
        <p className="text-sm font-medium">Card</p>
        <div className="rounded-lg border border-[color:var(--app-border)] bg-[color:var(--app-bg)] px-3 py-3">
          <CardElement options={options} onChange={() => setError(null)} />
        </div>
        {note && <p className={cn("text-xs", MUTED)}>{note}</p>}
      </div>
      {shownError && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {shownError}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy || !stripe}>
          {(busy || !stripe) && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
          {submitLabel}
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}

/** Enters and checks a card. The card number goes to Stripe only, never to our server. */
export function CardForm(props: Props) {
  const [stripe, setStripe] = useState<Stripe | null>(null);
  const [failed, setFailed] = useState(false);

  const load = () => {
    setFailed(false);
    void getStripe().then((loaded) => (loaded ? setStripe(loaded) : setFailed(true)));
  };
  useEffect(() => {
    if (KEY) load();
  }, []);

  if (!KEY) {
    return <p className={cn("text-sm", MUTED)}>Card payments aren’t available yet.</p>;
  }
  if (failed) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
        <span>The card form couldn’t be loaded.</span>
        <Button type="button" size="sm" variant="outline" onClick={load}>
          Try again
        </Button>
      </div>
    );
  }
  if (!stripe) {
    return (
      <p role="status" className={cn("flex items-center gap-2 text-sm", MUTED)}>
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading the card form…
      </p>
    );
  }
  return (
    <Elements stripe={stripe}>
      <Form {...props} />
    </Elements>
  );
}
