import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import session from "express-session";
import pgSessionFactory from "connect-pg-simple";
import { pool } from "./db/pool.js";
import { config, isProd } from "./config.js";
import { ensureCsrfToken, csrfProtection } from "./middleware/csrf.js";
import { rateLimit } from "./middleware/rateLimit.js";
import passport from "passport";
import { configurePassport } from "./auth/passport.js";
import { authRouter } from "./routes/auth.js";
import { oauthRouter } from "./routes/oauth.js";
import { groupsRouter } from "./routes/groups.js";
import { messagesRouter } from "./routes/messages.js";
import { filesRouter } from "./routes/files.js";
import { paymentsRouter } from "./routes/payments.js";
import { notificationsRouter } from "./routes/notifications.js";
import { stripeWebhookRouter } from "./routes/stripeWebhook.js";

export function createApp() {
  const app = express();

  // Trust proxy when deployed behind a load balancer
  app.set("trust proxy", 1);

  app.use(
    helmet({
      contentSecurityPolicy: false, // set at edge in production; UI is separate origin in dev
      hsts: isProd ? { maxAge: 15552000, includeSubDomains: true, preload: true } : false,
    })
  );

  app.use(
    cors({
      origin: config.APP_ORIGIN,
      credentials: true,
      allowedHeaders: ["content-type", config.CSRF_HEADER_NAME],
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    })
  );

  app.use(rateLimit);
  app.use(cookieParser());

  const PgSession = pgSessionFactory(session);
  app.use(
    session({
      name: config.SESSION_COOKIE_NAME,
      secret: config.SESSION_SECRET,
      resave: false,
      saveUninitialized: false,
      rolling: true,
      cookie: {
        httpOnly: true,
        secure: isProd,
        sameSite: "lax",
        maxAge: config.SESSION_TTL_SECONDS * 1000,
      },
      store: new PgSession({
        pool,
        tableName: "session",
        pruneSessionInterval: 60,
      }),
    })
  );

  configurePassport();
  app.use(passport.initialize());

  // Stripe webhook must receive raw body (no JSON parser), and should not be CSRF-protected.
  app.use("/api/stripe/webhook", express.raw({ type: "application/json" }), stripeWebhookRouter);

  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: false }));

  app.get("/api/health", (_req, res) => res.json({ ok: true }));

  app.use(ensureCsrfToken);
  app.get("/api/csrf", (req, res) => res.json({ csrfToken: req.session.csrfToken }));
  app.use(csrfProtection);

  app.use("/api/auth", authRouter);
  app.use("/api/auth/oauth", oauthRouter);
  app.use("/api/groups", groupsRouter);
  app.use("/api/groups", messagesRouter);
  app.use("/api/files", filesRouter);
  app.use("/api/payments", paymentsRouter);
  app.use("/api/notifications", notificationsRouter);

  // Error handler
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error(err);

    const status =
      typeof err === "object" &&
      err !== null &&
      "status" in err &&
      typeof (err as Record<string, unknown>).status === "number"
        ? ((err as Record<string, unknown>).status as number)
        : 500;

    const message =
      status >= 500
        ? "internal_error"
        : typeof err === "object" &&
            err !== null &&
            "message" in err &&
            typeof (err as Record<string, unknown>).message === "string"
          ? ((err as Record<string, unknown>).message as string)
          : "error";
    res.status(status).json({ error: message });
  });

  return app;
}

