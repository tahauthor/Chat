import { Router } from "express";
import { z } from "zod";
import { requireAuth, getSessionUser } from "../middleware/auth.js";
import { withTx } from "../db/pool.js";
import { sendEmail } from "../services/email.js";
import { sendPushNotification } from "../services/push.js";
import { config } from "../config.js";

export const notificationsRouter = Router();

notificationsRouter.use(requireAuth);

notificationsRouter.get("/config", (_req, res) => {
  res.json({ vapidPublicKey: config.VAPID_PUBLIC_KEY ?? null });
});

const SubscribeSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
});

notificationsRouter.post("/push/subscribe", async (req, res, next) => {
  try {
    const user = getSessionUser(req)!;
    const body = SubscribeSchema.parse(req.body);

    await withTx(
      async (db) => {
        await db.query(
          `
          INSERT INTO push_subscriptions (tenant_id, user_id, endpoint, p256dh, auth, user_agent)
          VALUES ($1,$2,$3,$4,$5,$6)
          ON CONFLICT (user_id, endpoint) DO UPDATE
            SET p256dh = EXCLUDED.p256dh,
                auth = EXCLUDED.auth,
                user_agent = EXCLUDED.user_agent,
                deleted_at = NULL
          `,
          [user.tenantId, user.id, body.endpoint, body.keys.p256dh, body.keys.auth, req.get("user-agent") ?? null]
        );
      },
      { tenantId: user.tenantId, userId: user.id }
    );

    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

const TestEmailSchema = z.object({
  to: z.string().email(),
});

notificationsRouter.post("/email/test", async (req, res, next) => {
  try {
    const user = getSessionUser(req)!;
    const body = TestEmailSchema.parse(req.body);

    await withTx(
      async (db) => {
        const { rows } = await db.query<{ id: string }>(
          "INSERT INTO notifications (tenant_id, user_id, channel, template_key, locale, payload) VALUES ($1,$2,'email','test','en',$3) RETURNING id",
          [user.tenantId, user.id, { subject: "Test email", text: "Hello from the notifications system." }]
        );
        const notificationId = rows[0]!.id;

        try {
          await sendEmail({
            to: body.to,
            subject: "Test email",
            html: "<p>Hello from the notifications system.</p>",
          });
          await db.query("UPDATE notifications SET status = 'sent', sent_at = now() WHERE id = $1", [notificationId]);
        } catch (err: unknown) {
          await db.query("UPDATE notifications SET status = 'failed', failure_reason = $2 WHERE id = $1", [
            notificationId,
            err instanceof Error ? err.message : "send_failed",
          ]);
        }
      },
      { tenantId: user.tenantId, userId: user.id }
    );

    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

notificationsRouter.post("/push/test", async (req, res, next) => {
  try {
    const user = getSessionUser(req)!;

    const subs = await withTx(
      async (db) => {
        const { rows } = await db.query<{ endpoint: string; p256dh: string; auth: string }>(
          "SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE deleted_at IS NULL"
        );
        return rows;
      },
      { tenantId: user.tenantId, userId: user.id }
    );

    const payload = { title: "Test notification", body: "Hello from push notifications." };

    for (const s of subs) {
      await sendPushNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload);
    }

    res.json({ ok: true, delivered: subs.length });
  } catch (e) {
    next(e);
  }
});

