import type { NextFunction, Request, Response } from "express";
import { RateLimiterMemory } from "rate-limiter-flexible";

const ipLimiter = new RateLimiterMemory({
  points: 300, // 300 requests
  duration: 60, // per 60s
});

const userLimiter = new RateLimiterMemory({
  points: 600,
  duration: 60,
});

export function rateLimit(req: Request, res: Response, next: NextFunction) {
  const ip = (req.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim() || req.ip || "unknown";
  const userId = req.session.user?.id;

  Promise.all([
    ipLimiter.consume(ip, 1),
    userId ? userLimiter.consume(userId, 1) : Promise.resolve(null),
  ])
    .then(() => next())
    .catch(() => res.status(429).json({ error: "rate_limited" }));
}

