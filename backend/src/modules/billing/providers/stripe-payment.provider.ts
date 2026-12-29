import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import Stripe from "stripe";
import {
  CardDetails,
  CreateCustomerParams,
  CreateCustomerResult,
  CreateDiscountParams,
  CreatePriceParams,
  CreatePriceResult,
  CreateProductParams,
  CreateProductResult,
  CreateSetupIntentParams,
  CreateSetupIntentResult,
  CreateSubscriptionParams,
  CreditParams,
  PaymentProvider,
  SubscriptionSnapshot,
} from "./payment-provider.interface";

export const CARD_DECLINED = "Your card was declined. Please try another card.";

@Injectable()
export class StripePaymentProvider implements PaymentProvider {
  readonly name = "stripe";
  private readonly logger = new Logger(StripePaymentProvider.name);
  private stripe: Stripe;

  constructor(private readonly config: ConfigService) {
    const secretKey = this.config.get<string>("STRIPE_SECRET_KEY");
    if (!secretKey) {
      throw new Error("STRIPE_SECRET_KEY is not configured");
    }
    this.stripe = new Stripe(secretKey, { apiVersion: "2024-06-20" as Stripe.LatestApiVersion });
  }

  /**
   * Runs one Stripe call. Stripe's own errors must not reach the browser as they are: their 401
   * (a wrong key) would sign the user out, and their texts can name keys and ids.
   */
  private async call<T>(request: (stripe: Stripe) => Promise<T>): Promise<T> {
    try {
      return await request(this.stripe);
    } catch (err: any) {
      if (err?.type === "StripeCardError") {
        throw new BadRequestException(err.message || CARD_DECLINED);
      }
      if (typeof err?.type === "string" && err.type.startsWith("Stripe")) {
        this.logger.error(`Stripe ${err.type} (${err.code ?? "no code"}): ${err.message}`);
        throw new ServiceUnavailableException(
          "The payment service can’t be used right now. Please try again later."
        );
      }
      throw err;
    }
  }

  /** Like `call`, but null when Stripe doesn't know the object (deleted, or made with other keys). */
  private async find<T>(request: (stripe: Stripe) => Promise<T>): Promise<T | null> {
    return this.call(async (stripe) => {
      try {
        const found = await request(stripe);
        return (found as { deleted?: boolean })?.deleted ? null : found;
      } catch (err: any) {
        if (err?.code === "resource_missing") return null;
        throw err;
      }
    });
  }

  async createCustomer(params: CreateCustomerParams): Promise<CreateCustomerResult> {
    const customer = await this.call((stripe) =>
      stripe.customers.create({
        email: params.email,
        name: params.name,
        metadata: params.metadata,
      })
    );
    return { customerId: customer.id };
  }

  async customerExists(customerId: string): Promise<boolean> {
    return !!(await this.find((stripe) => stripe.customers.retrieve(customerId)));
  }

  async createSetupIntent(params: CreateSetupIntentParams): Promise<CreateSetupIntentResult> {
    const intent = await this.call((stripe) =>
      stripe.setupIntents.create({
        customer: params.customerId,
        payment_method_types: ["card"],
        usage: "off_session",
        metadata: params.metadata,
      })
    );
    if (!intent.client_secret) {
      throw new Error("SetupIntent missing client_secret");
    }
    return { clientSecret: intent.client_secret, setupIntentId: intent.id };
  }

  /** Makes the card the customer's default one. A card of another customer is refused. */
  async useCard(customerId: string, paymentMethodId: string): Promise<CardDetails> {
    const pm = await this.find((stripe) => stripe.paymentMethods.retrieve(paymentMethodId));
    const owner = typeof pm?.customer === "string" ? pm.customer : pm?.customer?.id;
    if (!pm || (owner && owner !== customerId)) {
      throw new BadRequestException("This card can’t be used. Please enter it again.");
    }
    await this.call(async (stripe) => {
      if (!owner) await stripe.paymentMethods.attach(paymentMethodId, { customer: customerId });
      await stripe.customers.update(customerId, {
        invoice_settings: { default_payment_method: paymentMethodId },
      });
    });
    return {
      brand: pm.card?.brand,
      last4: pm.card?.last4,
      expMonth: pm.card?.exp_month,
      expYear: pm.card?.exp_year,
    };
  }

  /** Starts the subscription and charges the card at once, unless there is a trial. */
  async createSubscription(params: CreateSubscriptionParams): Promise<SubscriptionSnapshot> {
    const subscription = await this.call((stripe) =>
      stripe.subscriptions.create({
        customer: params.customerId,
        items: [{ price: params.priceId }],
        default_payment_method: params.paymentMethodId,
        payment_behavior: "allow_incomplete",
        expand: ["latest_invoice.payment_intent"],
        metadata: params.metadata,
        ...(params.trialDays ? { trial_period_days: params.trialDays } : {}),
        ...(params.couponId ? { discounts: [{ coupon: params.couponId }] } : {}),
      })
    );
    return toSnapshot(subscription);
  }

  async getSubscription(subscriptionId: string): Promise<SubscriptionSnapshot | null> {
    const subscription = await this.find((stripe) =>
      stripe.subscriptions.retrieve(subscriptionId, { expand: ["latest_invoice.payment_intent"] })
    );
    return subscription && toSnapshot(subscription);
  }

  async setSubscriptionCard(subscriptionId: string, paymentMethodId: string): Promise<void> {
    await this.call((stripe) =>
      stripe.subscriptions.update(subscriptionId, { default_payment_method: paymentMethodId })
    );
  }

  /**
   * Moves the subscription to another price. The difference is charged at once; when the card is
   * declined nothing changes. During a trial there is nothing to charge.
   */
  async changePrice(
    subscriptionId: string,
    priceId: string,
    { inTrial, dropDiscount }: { inTrial: boolean; dropDiscount: boolean }
  ): Promise<void> {
    await this.call(async (stripe) => {
      const sub = await stripe.subscriptions.retrieve(subscriptionId);
      const itemId = sub.items.data[0]?.id;
      if (!itemId) throw new Error(`Subscription ${subscriptionId} has no item`);
      await stripe.subscriptions.update(subscriptionId, {
        items: [{ id: itemId, price: priceId }],
        proration_behavior: inTrial ? "none" : "always_invoice",
        payment_behavior: "error_if_incomplete",
        ...(dropDiscount ? { discounts: "" as const } : {}),
      });
    });
  }

  async cancelSubscription(subscriptionId: string, atPeriodEnd = true): Promise<void> {
    await this.call((stripe) =>
      atPeriodEnd
        ? stripe.subscriptions.update(subscriptionId, { cancel_at_period_end: true })
        : stripe.subscriptions.cancel(subscriptionId)
    );
  }

  async resumeSubscription(subscriptionId: string): Promise<void> {
    await this.call((stripe) =>
      stripe.subscriptions.update(subscriptionId, { cancel_at_period_end: false })
    );
  }

  /** Tries an unpaid invoice again, with the default card. */
  async payInvoice(invoiceId: string): Promise<void> {
    await this.call((stripe) => stripe.invoices.pay(invoiceId));
  }

  /** A discount for one checkout. */
  async createDiscount(params: CreateDiscountParams): Promise<string> {
    const coupon = await this.call((stripe) =>
      stripe.coupons.create({
        name: params.name.slice(0, 40),
        max_redemptions: 1,
        duration: params.duration,
        ...(params.duration === "repeating" ? { duration_in_months: params.months } : {}),
        ...(params.percentOff
          ? { percent_off: params.percentOff }
          : { amount_off: toCents(params.amountOff ?? 0), currency: params.currency.toLowerCase() }),
      })
    );
    return coupon.id;
  }

  /** Takes an amount off the next invoice, which after a trial is the first one with a charge. */
  async creditNextInvoice(params: CreditParams): Promise<string> {
    const item = await this.call((stripe) =>
      stripe.invoiceItems.create({
        customer: params.customerId,
        subscription: params.subscriptionId,
        amount: -toCents(params.amount),
        currency: params.currency.toLowerCase(),
        description: params.description,
      })
    );
    return item.id;
  }

  async removeCredit(creditId: string): Promise<void> {
    await this.call((stripe) => stripe.invoiceItems.del(creditId));
  }

  async createProduct(params: CreateProductParams): Promise<CreateProductResult> {
    const product = await this.call((stripe) =>
      stripe.products.create({
        name: params.name,
        description: params.description || undefined,
        metadata: params.metadata,
      })
    );
    return { productId: product.id };
  }

  async productExists(productId: string): Promise<boolean> {
    return !!(await this.find((stripe) => stripe.products.retrieve(productId)));
  }

  async createPrice(params: CreatePriceParams): Promise<CreatePriceResult> {
    const price = await this.call((stripe) =>
      stripe.prices.create({
        product: params.productId,
        unit_amount: toCents(params.amount),
        currency: params.currency.toLowerCase(),
        recurring: { interval: params.interval },
      })
    );
    return { priceId: price.id };
  }

  /** Whether Stripe would charge exactly this amount for the price. */
  async priceMatches(priceId: string, wanted: Omit<CreatePriceParams, "productId">): Promise<boolean> {
    const price = await this.find((stripe) => stripe.prices.retrieve(priceId));
    return (
      !!price?.active &&
      price.unit_amount === toCents(wanted.amount) &&
      price.currency === wanted.currency.toLowerCase() &&
      price.recurring?.interval === wanted.interval
    );
  }

  async updateProduct(productId: string, params: Partial<CreateProductParams>): Promise<void> {
    await this.call((stripe) =>
      stripe.products.update(productId, {
        name: params.name,
        description: params.description,
        metadata: params.metadata,
      })
    );
  }

  verifyWebhook(payload: Buffer, signature: string): Stripe.Event {
    const secret = this.config.get<string>("STRIPE_WEBHOOK_SECRET");
    if (!secret) {
      throw new ServiceUnavailableException("STRIPE_WEBHOOK_SECRET is not configured");
    }
    try {
      return this.stripe.webhooks.constructEvent(payload, signature, secret);
    } catch (err: any) {
      if (err?.type !== "StripeSignatureVerificationError") throw err;
      this.logger.warn("Refused a Stripe message: the signature doesn't match");
      throw new BadRequestException("Invalid signature");
    }
  }
}

function toCents(amount: number): number {
  return Math.round(amount * 100);
}

function toDate(seconds: number | null | undefined): Date | null {
  return seconds ? new Date(seconds * 1000) : null;
}

/** Newer Stripe versions keep the period on the item instead of on the subscription. */
function toSnapshot(sub: any): SubscriptionSnapshot {
  const item = sub.items?.data?.[0];
  const invoice = typeof sub.latest_invoice === "object" ? sub.latest_invoice : null;
  const intent = typeof invoice?.payment_intent === "object" ? invoice.payment_intent : null;
  return {
    subscriptionId: sub.id,
    userId: sub.metadata?.userId ?? null,
    status: sub.status,
    trialStart: toDate(sub.trial_start),
    trialEnd: toDate(sub.trial_end),
    currentPeriodStart: toDate(sub.current_period_start ?? item?.current_period_start),
    currentPeriodEnd: toDate(sub.current_period_end ?? item?.current_period_end),
    cancelAtPeriodEnd: !!sub.cancel_at_period_end,
    canceledAt: toDate(sub.canceled_at),
    endedAt: toDate(sub.ended_at),
    latestInvoice: invoice,
    needsConfirmation: intent?.status === "requires_action",
    clientSecret: intent?.client_secret ?? null,
    declineMessage: intent?.last_payment_error?.message ?? null,
  };
}
