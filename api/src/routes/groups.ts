import { Router } from "express";
import { z } from "zod";
import { requireAuth, getSessionUser } from "../middleware/auth.js";
import { withTx } from "../db/pool.js";

export const groupsRouter = Router();

const CreateSchema = z.object({ name: z.string().min(1).max(80) });
const UpdateSchema = z.object({ name: z.string().min(1).max(80) });

groupsRouter.use(requireAuth);

groupsRouter.get("/", async (req, res) => {
  const user = getSessionUser(req)!;
  const groups = await withTx(
    async (db) => {
      const { rows } = await db.query<{ id: string; name: string; created_at: string }>(
        "SELECT id, name, created_at FROM groups WHERE deleted_at IS NULL ORDER BY created_at DESC"
      );
      return rows;
    },
    { tenantId: user.tenantId, userId: user.id }
  );
  res.json({ groups });
});

groupsRouter.post("/", async (req, res, next) => {
  try {
    const user = getSessionUser(req)!;
    const body = CreateSchema.parse(req.body);
    const created = await withTx(
      async (db) => {
        const { rows } = await db.query<{ id: string; name: string }>(
          "INSERT INTO groups (tenant_id, name, created_by) VALUES ($1, $2, $3) RETURNING id, name",
          [user.tenantId, body.name, user.id]
        );
        return rows[0]!;
      },
      { tenantId: user.tenantId, userId: user.id }
    );
    res.status(201).json({ group: created });
  } catch (e) {
    next(e);
  }
});

groupsRouter.patch("/:groupId", async (req, res, next) => {
  try {
    const user = getSessionUser(req)!;
    const body = UpdateSchema.parse(req.body);
    const groupId = req.params.groupId!;

    const updated = await withTx(
      async (db) => {
        const { rows } = await db.query<{ id: string; name: string }>(
          "UPDATE groups SET name = $1 WHERE id = $2 AND deleted_at IS NULL RETURNING id, name",
          [body.name, groupId]
        );
        return rows[0] ?? null;
      },
      { tenantId: user.tenantId, userId: user.id }
    );

    if (!updated) return res.status(404).json({ error: "not_found" });
    res.json({ group: updated });
  } catch (e) {
    next(e);
  }
});

groupsRouter.delete("/:groupId", async (req, res) => {
  const user = getSessionUser(req)!;
  const groupId = req.params.groupId!;

  const ok = await withTx(
    async (db) => {
      const r = await db.query("UPDATE groups SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL", [groupId]);
      return r.rowCount === 1;
    },
    { tenantId: user.tenantId, userId: user.id }
  );

  if (!ok) return res.status(404).json({ error: "not_found" });
  res.json({ ok: true });
});

groupsRouter.post("/:groupId/restore", async (req, res) => {
  const user = getSessionUser(req)!;
  const groupId = req.params.groupId!;

  const ok = await withTx(
    async (db) => {
      const r = await db.query("UPDATE groups SET deleted_at = NULL WHERE id = $1 AND deleted_at IS NOT NULL", [groupId]);
      return r.rowCount === 1;
    },
    { tenantId: user.tenantId, userId: user.id }
  );

  if (!ok) return res.status(404).json({ error: "not_found" });
  res.json({ ok: true });
});

