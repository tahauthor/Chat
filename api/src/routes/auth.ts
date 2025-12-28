import { Router } from "express";
import { z } from "zod";
import argon2 from "argon2";
import { withTx } from "../db/pool.js";
import { randomToken, sha256Base64Url } from "../utils/crypto.js";
import { sendPasswordResetEmail } from "../services/email.js";
import { config } from "../config.js";

export const authRouter = Router();

const RegisterSchema = z.object({
  email: z.string().email().max(320),
  password: z.string().min(8).max(200),
  displayName: z.string().min(1).max(80).optional(),
});

const LoginSchema = z.object({
  email: z.string().email().max(320),
  password: z.string().min(1).max(200),
});

const ResetRequestSchema = z.object({
  email: z.string().email().max(320),
});

const ResetConfirmSchema = z.object({
  token: z.string().min(10),
  newPassword: z.string().min(8).max(200),
});

async function hashPassword(password: string) {
  return await argon2.hash(password, { type: argon2.argon2id });
}

async function verifyPassword(hash: string, password: string) {
  return await argon2.verify(hash, password);
}

async function createTenantAndUser(input: { email: string; passwordHash: string; displayName?: string }) {
  return await withTx(async (db) => {
    const tenant = await db.query<{ id: string }>("INSERT INTO tenants (name) VALUES ($1) RETURNING id", [
      `Tenant for ${input.email}`,
    ]);
    const tenantId = tenant.rows[0]!.id;

    const user = await db.query<{ id: string; tenant_id: string; email: string; display_name: string | null }>(
      `
      INSERT INTO users (tenant_id, email, password_hash, display_name)
      VALUES ($1, $2, $3, $4)
      RETURNING id, tenant_id, email, display_name
      `,
      [tenantId, input.email.toLowerCase(), input.passwordHash, input.displayName ?? null]
    );
    return user.rows[0]!;
  });
}

authRouter.get("/me", async (req, res) => {
  if (!req.session.user) return res.json({ user: null });
  const { id } = req.session.user;

  const user = await withTx(
    async (db) => {
      const { rows } = await db.query<{ id: string; email: string; display_name: string | null }>(
        "SELECT id, email, display_name FROM users WHERE id = $1 AND deleted_at IS NULL",
        [id]
      );
      return rows[0] ?? null;
    },
    { tenantId: req.session.user.tenantId, userId: req.session.user.id }
  );

  return res.json({ user });
});

authRouter.post("/register", async (req, res, next) => {
  try {
    const body = RegisterSchema.parse(req.body);
    const passwordHash = await hashPassword(body.password);
    const user = await createTenantAndUser({ email: body.email, passwordHash, displayName: body.displayName });

    req.session.regenerate((err) => {
      if (err) return next(err);
      req.session.user = { id: user.id, tenantId: user.tenant_id };
      req.session.csrfToken = randomToken(32);
      res.status(201).json({ user: { id: user.id, email: user.email, displayName: user.display_name } });
    });
  } catch (e) {
    next(e);
  }
});

authRouter.post("/login", async (req, res, next) => {
  try {
    const body = LoginSchema.parse(req.body);
    const email = body.email.toLowerCase();

    const user = await withTx(async (db) => {
      const { rows } = await db.query<{
        id: string;
        tenant_id: string;
        email: string;
        password_hash: string | null;
        display_name: string | null;
      }>("SELECT id, tenant_id, email, password_hash, display_name FROM users WHERE email = $1 AND deleted_at IS NULL", [
        email,
      ]);
      return rows[0] ?? null;
    });

    if (!user || !user.password_hash) return res.status(401).json({ error: "invalid_credentials" });
    const ok = await verifyPassword(user.password_hash, body.password);
    if (!ok) return res.status(401).json({ error: "invalid_credentials" });

    req.session.regenerate((err) => {
      if (err) return next(err);
      req.session.user = { id: user.id, tenantId: user.tenant_id };
      req.session.csrfToken = randomToken(32);
      res.json({ user: { id: user.id, email: user.email, displayName: user.display_name } });
    });
  } catch (e) {
    next(e);
  }
});

authRouter.post("/logout", async (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

authRouter.post("/password-reset/request", async (req, res, next) => {
  try {
    const body = ResetRequestSchema.parse(req.body);
    const email = body.email.toLowerCase();

    // Always respond OK to avoid account enumeration.
    await withTx(async (db) => {
      const { rows } = await db.query<{ id: string }>("SELECT id FROM users WHERE email = $1 AND deleted_at IS NULL", [email]);
      const user = rows[0];
      if (!user) return;

      const raw = randomToken(32);
      const tokenSha = sha256Base64Url(raw);
      const minutes = 30;
      const expiresAt = new Date(Date.now() + minutes * 60_000);

      await db.query(
        "INSERT INTO password_reset_tokens (user_id, token_sha256, expires_at) VALUES ($1, $2, $3)",
        [user.id, tokenSha, expiresAt]
      );

      const resetUrl = `${config.APP_ORIGIN}/reset-password?token=${encodeURIComponent(raw)}`;
      await sendPasswordResetEmail({ to: email, resetUrl, minutes });
    });

    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

authRouter.post("/password-reset/confirm", async (req, res, next) => {
  try {
    const body = ResetConfirmSchema.parse(req.body);
    const tokenSha = sha256Base64Url(body.token);
    const newHash = await hashPassword(body.newPassword);

    const updated = await withTx(async (db) => {
      const { rows } = await db.query<{ user_id: string }>(
        `
        SELECT user_id
        FROM password_reset_tokens
        WHERE token_sha256 = $1
          AND used_at IS NULL
          AND expires_at > now()
        `,
        [tokenSha]
      );
      const row = rows[0];
      if (!row) return false;

      await db.query("UPDATE users SET password_hash = $1 WHERE id = $2", [newHash, row.user_id]);
      await db.query("UPDATE password_reset_tokens SET used_at = now() WHERE token_sha256 = $1", [tokenSha]);
      return true;
    });

    if (!updated) return res.status(400).json({ error: "invalid_or_expired_token" });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

