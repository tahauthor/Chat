import { Router } from "express";
import { z } from "zod";
import { requireAuth, getSessionUser } from "../middleware/auth.js";
import { withTx } from "../db/pool.js";
import { config } from "../config.js";
import { randomToken } from "../utils/crypto.js";
import {
  computeOrderAmount,
  createMarketplacePaymentIntent,
  createOneTimePaymentIntent,
  stripe,
  assertStripeEnabled,
} from "../services/stripe.js";

export const paymentsRouter = Router();

paymentsRouter.use(requireAuth);

paymentsRouter.get("/config", (_req, res) => {
  res.json({
    publishableKey: config.STRIPE_PUBLISHABLE_KEY ?? null,
    currency: "usd",
  });
});

const CheckoutSchema = z.object({
  items: z.array(z.object({ sku: z.string().min(1), qty: z.number().int() })).min(1),
  mode: z.enum(["one_time", "marketplace"]).default("one_time"),
  destinationAccountId: z.string().optional(), // required for marketplace
});

paymentsRouter.post("/checkout", async (req, res, next) => {
  try {
    const user = getSessionUser(req)!;
    const body = CheckoutSchema.parse(req.body);
    assertStripeEnabled();

    if (body.mode === "marketplace" && !body.destinationAccountId) {
      return res.status(400).json({ error: "destination_account_required" });
    }

    // Server-side amount validation
    const { amount, currency } = computeOrderAmount({ items: body.items });

    const idempotencyKey = `checkout_${user.id}_${randomToken(12)}`;

    const intent =
      body.mode === "marketplace"
        ? await createMarketplacePaymentIntent({
            amount,
            currency,
            destinationAccountId: body.destinationAccountId!,
            applicationFeeAmount: Math.round((amount * config.STRIPE_PLATFORM_COMMISSION_BPS) / 10_000),
            customerEmail: undefined,
            metadata: { tenantId: user.tenantId, userId: user.id, mode: "marketplace" },
            captureMethod: "manual",
            idempotencyKey,
          })
        : await createOneTimePaymentIntent({
            amount,
            currency,
            customerEmail: undefined,
            metadata: { tenantId: user.tenantId, userId: user.id, mode: "one_time" },
            captureMethod: "automatic",
            idempotencyKey,
          });

    const paymentRecord = await withTx(
      async (db) => {
        const { rows } = await db.query<{ id: string }>(
          `
          INSERT INTO payments (tenant_id, user_id, stripe_payment_intent_id, amount, currency, status, metadata)
          VALUES ($1,$2,$3,$4,$5,$6,$7)
          RETURNING id
          `,
          [user.tenantId, user.id, intent.id, amount, currency, intent.status, { items: body.items, mode: body.mode }]
        );
        return rows[0]!;
      },
      { tenantId: user.tenantId, userId: user.id }
    );

    res.status(201).json({
      paymentId: paymentRecord.id,
      clientSecret: intent.client_secret,
      amount,
      currency,
      status: intent.status,
    });
  } catch (e) {
    next(e);
  }
});

// Capture for "escrow"/manual capture marketplace intents (authorization -> capture later)
const CaptureSchema = z.object({ paymentIntentId: z.string().min(1) });
paymentsRouter.post("/capture", async (req, res, next) => {
  try {
    const user = getSessionUser(req)!;
    const body = CaptureSchema.parse(req.body);
    assertStripeEnabled();

    // Ensure the intent belongs to the logged-in user (DB check enforced by RLS)
    const payment = await withTx(
      async (db) => {
        const { rows } = await db.query<{ stripe_payment_intent_id: string }>(
          "SELECT stripe_payment_intent_id FROM payments WHERE stripe_payment_intent_id = $1 AND deleted_at IS NULL",
          [body.paymentIntentId]
        );
        return rows[0] ?? null;
      },
      { tenantId: user.tenantId, userId: user.id }
    );
    if (!payment) return res.status(404).json({ error: "not_found" });

    const captured = await stripe!.paymentIntents.capture(body.paymentIntentId);

    await withTx(
      async (db) => {
        await db.query("UPDATE payments SET status = $1 WHERE stripe_payment_intent_id = $2", [captured.status, captured.id]);
      },
      { tenantId: user.tenantId, userId: user.id }
    );

    res.json({ status: captured.status });
  } catch (e) {
    next(e);
  }
});

