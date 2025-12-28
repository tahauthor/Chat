import Stripe from "stripe";
import { config } from "../config.js";

const stripeEnabled = Boolean(config.STRIPE_SECRET_KEY);

export const stripe = stripeEnabled
  ? new Stripe(config.STRIPE_SECRET_KEY!, {
      apiVersion: "2025-12-15.clover",
      typescript: true,
    })
  : null;

export function assertStripeEnabled() {
  if (!stripe) throw new Error("stripe_not_configured");
}

// Example server-side pricing table (demo)
const PRICE_TABLE: Record<string, { unitAmount: number; currency: string }> = {
  "sku_basic": { unitAmount: 500, currency: "usd" },
  "sku_pro": { unitAmount: 1500, currency: "usd" },
};

export function computeOrderAmount(input: { items: Array<{ sku: string; qty: number }> }) {
  let amount = 0;
  let currency: string | null = null;
  for (const item of input.items) {
    const price = PRICE_TABLE[item.sku];
    if (!price) throw new Error("unknown_sku");
    if (!Number.isInteger(item.qty) || item.qty <= 0 || item.qty > 100) throw new Error("invalid_qty");
    currency ??= price.currency;
    if (currency !== price.currency) throw new Error("mixed_currency_not_supported");
    amount += price.unitAmount * item.qty;
  }
  if (!currency) throw new Error("empty_order");
  return { amount, currency };
}

export async function createOneTimePaymentIntent(opts: {
  amount: number;
  currency: string;
  customerEmail?: string;
  metadata?: Record<string, string>;
  captureMethod?: Stripe.PaymentIntentCreateParams.CaptureMethod;
  idempotencyKey: string;
}) {
  assertStripeEnabled();
  return await stripe!.paymentIntents.create(
    {
      amount: opts.amount,
      currency: opts.currency,
      receipt_email: opts.customerEmail,
      automatic_payment_methods: { enabled: true },
      capture_method: opts.captureMethod ?? "automatic",
      metadata: opts.metadata,
    },
    { idempotencyKey: opts.idempotencyKey }
  );
}

// Marketplace: destination charge with application fee (commission)
export async function createMarketplacePaymentIntent(opts: {
  amount: number;
  currency: string;
  destinationAccountId: string;
  applicationFeeAmount: number;
  customerEmail?: string;
  metadata?: Record<string, string>;
  captureMethod?: Stripe.PaymentIntentCreateParams.CaptureMethod;
  idempotencyKey: string;
}) {
  assertStripeEnabled();
  return await stripe!.paymentIntents.create(
    {
      amount: opts.amount,
      currency: opts.currency,
      receipt_email: opts.customerEmail,
      automatic_payment_methods: { enabled: true },
      capture_method: opts.captureMethod ?? "manual", // supports "escrow"-style authorization
      application_fee_amount: opts.applicationFeeAmount,
      transfer_data: { destination: opts.destinationAccountId },
      metadata: opts.metadata,
    },
    { idempotencyKey: opts.idempotencyKey }
  );
}

export function constructStripeEvent(rawBody: Buffer, signatureHeader: string) {
  assertStripeEnabled();
  if (!config.STRIPE_WEBHOOK_SECRET) throw new Error("stripe_webhook_secret_missing");
  return stripe!.webhooks.constructEvent(rawBody, signatureHeader, config.STRIPE_WEBHOOK_SECRET);
}

