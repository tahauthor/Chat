import type { NextFunction, Request, Response } from "express";
import { config } from "../config.js";
import { randomToken, timingSafeEqual } from "../utils/crypto.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function ensureCsrfToken(req: Request, _res: Response, next: NextFunction) {
  if (!req.session.csrfToken) {
    req.session.csrfToken = randomToken(32);
  }
  next();
}

export function csrfProtection(req: Request, res: Response, next: NextFunction) {
  if (SAFE_METHODS.has(req.method)) return next();

  const expected = req.session.csrfToken;
  if (!expected) return res.status(403).json({ error: "csrf_missing" });

  const provided = req.header(config.CSRF_HEADER_NAME);
  if (!provided) return res.status(403).json({ error: "csrf_missing" });

  if (!timingSafeEqual(expected, provided)) return res.status(403).json({ error: "csrf_invalid" });
  return next();
}

