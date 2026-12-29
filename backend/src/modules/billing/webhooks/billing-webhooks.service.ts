import { Injectable, Logger } from "@nestjs/common";
import {
  BillingPaymentStatus,
  BillingWebhookStatus,
} from "@prisma/client";
import Stripe from "stripe";
import { PrismaService } from "../../../common/prisma/prisma.service";
import { StripePaymentProvider } from "../providers/stripe-payment.provider";
import { BillingSubscriptionsService } from "../subscriptions/billing-subscriptions.service";
import { BillingEmailService } from "../emails/billing-email.service";
import { ProviderInvoice } from "../providers/payment-provider.interface";
import { wasActivated } from "../subscription-access.util";

@Injectable()
export class BillingWebhooksService {
  private readonly logger = new Logger(BillingWebhooksService.name);

  constructor(
    private prisma: PrismaService,
    private stripe: StripePaymentProvider,
    private subscriptions: BillingSubscriptionsService,
    private emailService: BillingEmailService
  ) {}

  async handleStripeWebhook(payload: Buffer, signature: string) {
    const event = this.stripe.verifyWebhook(payload, signature) as Stripe.Event;

    const existing = await this.prisma.billingWebhookEvent.findUnique({
      where: { eventId: event.id },
    });
    if (existing?.status === BillingWebhookStatus.PROCESSED) {
      return { received: true, duplicate: true };
    }

    const record = await this.prisma.billingWebhookEvent.upsert({
      where: { eventId: event.id },
      create: {
        eventId: event.id,
        eventType: event.type,
        payload: event as object,
        status: BillingWebhookStatus.PENDING,
      },
      update: {},
    });

    try {
      await this.processEvent(event);
      await this.prisma.billingWebhookEvent.update({
        where: { id: record.id },
        data: { status: BillingWebhookStatus.PROCESSED, processedAt: new Date() },
      });
    } catch (err: any) {
      this.logger.error(`Webhook ${event.type} failed: ${err?.message}`);
      await this.prisma.billingWebhookEvent.update({
        where: { id: record.id },
        data: {
          status: BillingWebhookStatus.FAILED,
          errorMessage: err?.message,
          processedAt: new Date(),
        },
      });
      throw err;
    }

    return { received: true };
  }

  /** Messages can come late, twice or out of order, so they only say what to look up. */
  private async processEvent(event: Stripe.Event) {
    switch (event.type) {
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
        await this.subscriptions.syncFromStripe(event.data.object.id);
        break;
      case "customer.subscription.trial_will_end":
        await this.handleTrialWillEnd(event.data.object);
        break;
      case "invoice.finalized":
      case "invoice.paid":
        await this.handleInvoice(event.data.object);
        break;
      case "invoice.payment_failed":
        await this.handleInvoicePaymentFailed(event.data.object);
        break;
      case "payment_intent.succeeded":
        await this.handlePaymentSucceeded(event.data.object as Stripe.PaymentIntent);
        break;
      case "payment_intent.payment_failed":
        await this.handlePaymentFailed(event.data.object as Stripe.PaymentIntent);
        break;
      case "payment_method.attached":
        await this.handlePaymentMethodAttached(event.data.object as Stripe.PaymentMethod);
        break;
      default:
        this.logger.debug(`Unhandled webhook event: ${event.type}`);
    }
  }

  private async handleTrialWillEnd(stripeSub: Stripe.Subscription) {
    const sub = await this.subscriptions.syncFromStripe(stripeSub.id);
    if (!sub || sub.cancelAtPeriodEnd) return;
    await this.emailService.sendTrialEnding(sub.user, sub);
  }

  /** Newer Stripe versions moved the subscription of an invoice. */
  private subscriptionOf(invoice: any): string | null {
    const sub = invoice.subscription ?? invoice.parent?.subscription_details?.subscription;
    return typeof sub === "string" ? sub : sub?.id ?? null;
  }

  private async handleInvoice(invoice: Stripe.Invoice) {
    const id = this.subscriptionOf(invoice);
    return id ? this.subscriptions.syncFromStripe(id, invoice as ProviderInvoice) : null;
  }

  private async handleInvoicePaymentFailed(invoice: Stripe.Invoice) {
    const sub = await this.handleInvoice(invoice);
    // A declined first payment is already shown at the checkout.
    if (sub && wasActivated(sub)) await this.emailService.sendPaymentFailed(sub.user, sub);
  }

  private async handlePaymentSucceeded(pi: Stripe.PaymentIntent) {
    const userId = pi.metadata?.userId;
    if (!userId) return;

    await this.subscriptions.recordPayment(
      userId,
      pi.metadata?.subscriptionId ?? null,
      (pi.amount_received ?? pi.amount) / 100,
      (pi.currency ?? "usd").toUpperCase(),
      pi.id,
      BillingPaymentStatus.SUCCEEDED,
      pi.description ?? undefined
    );
  }

  private async handlePaymentFailed(pi: Stripe.PaymentIntent) {
    const userId = pi.metadata?.userId;
    if (!userId) return;

    await this.subscriptions.recordPayment(
      userId,
      pi.metadata?.subscriptionId ?? null,
      pi.amount / 100,
      (pi.currency ?? "usd").toUpperCase(),
      pi.id,
      BillingPaymentStatus.FAILED,
      pi.last_payment_error?.message
    );
  }

  private async handlePaymentMethodAttached(pm: Stripe.PaymentMethod) {
    const userId = pm.metadata?.userId;
    if (!userId || pm.type !== "card" || !pm.card) return;

    await this.prisma.billingPaymentMethod.upsert({
      where: {
        provider_providerMethodId: { provider: "stripe", providerMethodId: pm.id },
      },
      create: {
        userId,
        provider: "stripe",
        providerMethodId: pm.id,
        cardBrand: pm.card.brand,
        cardLast4: pm.card.last4,
        cardExpMonth: pm.card.exp_month,
        cardExpYear: pm.card.exp_year,
      },
      update: {
        cardBrand: pm.card.brand,
        cardLast4: pm.card.last4,
        cardExpMonth: pm.card.exp_month,
        cardExpYear: pm.card.exp_year,
        isActive: true,
      },
    });
  }
}
