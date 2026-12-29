export interface CreateCustomerParams {
  email: string;
  name?: string;
  metadata?: Record<string, string>;
}

export interface CreateCustomerResult {
  customerId: string;
}

export interface CreateSetupIntentParams {
  customerId: string;
  metadata?: Record<string, string>;
}

export interface CreateSetupIntentResult {
  clientSecret: string;
  setupIntentId: string;
}

export interface CardDetails {
  brand?: string;
  last4?: string;
  expMonth?: number;
  expYear?: number;
}

export interface CreateSubscriptionParams {
  customerId: string;
  priceId: string;
  paymentMethodId: string;
  trialDays?: number;
  couponId?: string;
  metadata?: Record<string, string>;
}

/** An invoice as the provider sends it, only with the fields used here. */
export interface ProviderInvoice {
  id: string;
  number?: string | null;
  status?: string | null;
  amount_due?: number;
  amount_paid?: number;
  currency?: string;
  period_start?: number;
  period_end?: number;
  billing_reason?: string | null;
  payment_intent?: string | { id: string } | null;
}

/** A subscription as the provider has it right now. */
export interface SubscriptionSnapshot {
  subscriptionId: string;
  userId: string | null;
  status: string;
  trialStart: Date | null;
  trialEnd: Date | null;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  canceledAt: Date | null;
  endedAt: Date | null;
  latestInvoice: ProviderInvoice | null;
  /** The bank wants the customer to confirm the payment. */
  needsConfirmation: boolean;
  clientSecret: string | null;
  declineMessage: string | null;
}

export interface CreateDiscountParams {
  name: string;
  currency: string;
  duration: "once" | "repeating" | "forever";
  months?: number;
  percentOff?: number;
  amountOff?: number;
}

export interface CreditParams {
  customerId: string;
  subscriptionId: string;
  amount: number;
  currency: string;
  description: string;
}

export interface CreatePriceParams {
  productId: string;
  amount: number;
  currency: string;
  interval: "month" | "year";
}

export interface CreatePriceResult {
  priceId: string;
}

export interface CreateProductParams {
  name: string;
  description?: string;
  metadata?: Record<string, string>;
}

export interface CreateProductResult {
  productId: string;
}

export interface PaymentProvider {
  readonly name: string;
  createCustomer(params: CreateCustomerParams): Promise<CreateCustomerResult>;
  customerExists(customerId: string): Promise<boolean>;
  createSetupIntent(params: CreateSetupIntentParams): Promise<CreateSetupIntentResult>;
  useCard(customerId: string, paymentMethodId: string): Promise<CardDetails>;
  createSubscription(params: CreateSubscriptionParams): Promise<SubscriptionSnapshot>;
  getSubscription(subscriptionId: string): Promise<SubscriptionSnapshot | null>;
  setSubscriptionCard(subscriptionId: string, paymentMethodId: string): Promise<void>;
  changePrice(
    subscriptionId: string,
    priceId: string,
    options: { inTrial: boolean; dropDiscount: boolean }
  ): Promise<void>;
  cancelSubscription(subscriptionId: string, atPeriodEnd?: boolean): Promise<void>;
  resumeSubscription(subscriptionId: string): Promise<void>;
  payInvoice(invoiceId: string): Promise<void>;
  createDiscount(params: CreateDiscountParams): Promise<string>;
  creditNextInvoice(params: CreditParams): Promise<string>;
  removeCredit(creditId: string): Promise<void>;
  createProduct(params: CreateProductParams): Promise<CreateProductResult>;
  productExists(productId: string): Promise<boolean>;
  createPrice(params: CreatePriceParams): Promise<CreatePriceResult>;
  priceMatches(priceId: string, wanted: Omit<CreatePriceParams, "productId">): Promise<boolean>;
  updateProduct(productId: string, params: Partial<CreateProductParams>): Promise<void>;
  verifyWebhook(payload: Buffer, signature: string): unknown;
}

export const PAYMENT_PROVIDER = Symbol("PAYMENT_PROVIDER");
