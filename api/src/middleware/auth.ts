import type { NextFunction, Request, Response } from "express";

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.session.user) {
    return res.status(401).json({ error: "unauthorized" });
  }
  next();
}

export function getSessionUser(req: Request) {
  const u = req.session.user;
  if (!u) return null;
  return { id: u.id, tenantId: u.tenantId };
}

