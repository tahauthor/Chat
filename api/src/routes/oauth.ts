import { Router } from "express";
import passport from "passport";
import { randomToken } from "../utils/crypto.js";
import { config } from "../config.js";

export const oauthRouter = Router();

type Provider = "google" | "github" | "facebook";

function providerStrategy(provider: Provider) {
  return provider;
}

oauthRouter.get("/:provider", (req, res, next) => {
  const provider = req.params.provider as Provider;
  if (!["google", "github", "facebook"].includes(provider)) return res.status(404).json({ error: "not_found" });

  const strategy = providerStrategy(provider);
  const state = randomToken(16);
  req.session.oauthState = { ...(req.session.oauthState ?? {}), [provider]: state };

  const opts: passport.AuthenticateOptions & { scope: string[] } =
    provider === "google"
      ? { scope: ["profile", "email"], state, session: false }
      : provider === "github"
        ? { scope: ["user:email"], state, session: false }
        : { scope: ["email"], state, session: false };

  passport.authenticate(strategy as string, opts)(req, res, next);
});

oauthRouter.get("/:provider/callback", (req, res, next) => {
  const provider = req.params.provider as Provider;
  if (!["google", "github", "facebook"].includes(provider)) return res.status(404).json({ error: "not_found" });

  const expectedState = req.session.oauthState?.[provider];
  const receivedState = typeof req.query.state === "string" ? req.query.state : null;
  if (!expectedState || !receivedState || expectedState !== receivedState) {
    return res.redirect(`${config.APP_ORIGIN}/login?error=oauth_state_mismatch`);
  }

  passport.authenticate(providerStrategy(provider) as string, { session: false }, (err: unknown, user: unknown) => {
    if (err || !user || typeof user !== "object") {
      return res.redirect(`${config.APP_ORIGIN}/login?error=oauth_failed`);
    }

    const u = user as { id?: unknown; tenant_id?: unknown };
    if (typeof u.id !== "string" || typeof u.tenant_id !== "string") {
      return res.redirect(`${config.APP_ORIGIN}/login?error=oauth_failed`);
    }
    const userId = u.id;
    const tenantId = u.tenant_id;

    req.session.regenerate((regenErr) => {
      if (regenErr) return next(regenErr);
      req.session.user = { id: userId, tenantId };
      req.session.csrfToken = randomToken(32);
      res.redirect(`${config.APP_ORIGIN}/app`);
    });
  })(req, res, next);
});

