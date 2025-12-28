import { Router } from "express";
import { withClient, withTx } from "../db/pool.js";
import { constructStripeEvent } from "../services/stripe.js";
import type Stripe from "stripe";

export const stripeWebhookRouter = Router();

stripeWebhookRouter.post("/", async (req, res, next) => {
  try {
    const signature = req.header("stripe-signature");
    if (!signature) return res.status(400).json({ error: "missing_signature" });

    const rawBody = req.body as Buffer;
    const event = constructStripeEvent(rawBody, signature);

    // Idempotency: record event id. If already seen, exit early.
    const inserted = await withClient(async (db) => {
      const r = await db.query(
        "INSERT INTO stripe_webhook_events (id, type) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING",
        [event.id, event.type]
      );
      return r.rowCount === 1;
    });
    if (!inserted) return res.json({ received: true, idempotent: true });

    // Process relevant events
    if (event.type.startsWith("payment_intent.")) {
      const pi = event.data.object as Stripe.PaymentIntent;
      const tenantId = pi?.metadata?.tenantId as string | undefined;
      const userId = pi?.metadata?.userId as string | undefined;

      if (tenantId && userId) {
        await withTx(
          async (db) => {
            await db.query("UPDATE payments SET status = $1 WHERE stripe_payment_intent_id = $2", [pi.status, pi.id]);
            await db.query("UPDATE stripe_webhook_events SET processed_at = now() WHERE id = $1", [event.id]);
          },
          { tenantId, userId }
        );
      } else {
        await withClient(async (db) => {
          await db.query("UPDATE stripe_webhook_events SET last_error = $2, processed_at = now() WHERE id = $1", [
            event.id,
            "missing_metadata_tenant_or_user",
          ]);
        });
      }
    } else {
      await withClient(async (db) => {
        await db.query("UPDATE stripe_webhook_events SET processed_at = now() WHERE id = $1", [event.id]);
      });
    }

    res.json({ received: true });
  } catch (e) {
    next(e);
  }
});

