import { Router } from "express";
import { z } from "zod";
import { requireAuth, getSessionUser } from "../middleware/auth.js";
import { withTx } from "../db/pool.js";

export const messagesRouter = Router();

const CreateSchema = z.object({ body: z.string().min(1).max(2000) });

messagesRouter.use(requireAuth);

messagesRouter.get("/:groupId/messages", async (req, res) => {
  const user = getSessionUser(req)!;
  const groupId = req.params.groupId!;

  const messages = await withTx(
    async (db) => {
      const group = await db.query("SELECT id FROM groups WHERE id = $1 AND deleted_at IS NULL", [groupId]);
      if (group.rowCount !== 1) return null;

      const { rows } = await db.query<{ id: string; body: string; author_id: string; created_at: string }>(
        "SELECT id, body, author_id, created_at FROM messages WHERE group_id = $1 AND deleted_at IS NULL ORDER BY created_at ASC",
        [groupId]
      );
      return rows;
    },
    { tenantId: user.tenantId, userId: user.id }
  );

  if (!messages) return res.status(404).json({ error: "not_found" });
  res.json({ messages });
});

messagesRouter.post("/:groupId/messages", async (req, res, next) => {
  try {
    const user = getSessionUser(req)!;
    const groupId = req.params.groupId!;
    const body = CreateSchema.parse(req.body);

    const msg = await withTx(
      async (db) => {
        const group = await db.query("SELECT id FROM groups WHERE id = $1 AND deleted_at IS NULL", [groupId]);
        if (group.rowCount !== 1) return null;

        const { rows } = await db.query<{ id: string; body: string; created_at: string }>(
          "INSERT INTO messages (tenant_id, group_id, author_id, body) VALUES ($1, $2, $3, $4) RETURNING id, body, created_at",
          [user.tenantId, groupId, user.id, body.body]
        );
        return rows[0]!;
      },
      { tenantId: user.tenantId, userId: user.id }
    );

    if (!msg) return res.status(404).json({ error: "not_found" });
    res.status(201).json({ message: msg });
  } catch (e) {
    next(e);
  }
});

messagesRouter.delete("/:groupId/messages/:messageId", async (req, res) => {
  const user = getSessionUser(req)!;
  const messageId = req.params.messageId!;

  const ok = await withTx(
    async (db) => {
      const r = await db.query("UPDATE messages SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL", [messageId]);
      return r.rowCount === 1;
    },
    { tenantId: user.tenantId, userId: user.id }
  );

  if (!ok) return res.status(404).json({ error: "not_found" });
  res.json({ ok: true });
});

