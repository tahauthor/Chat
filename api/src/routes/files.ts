import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import crypto from "node:crypto";
import { requireAuth, getSessionUser } from "../middleware/auth.js";
import { withTx } from "../db/pool.js";
import { uploadBuffer, signedDownloadUrl, imageUrl } from "../services/cloudinary.js";
import { scanBufferForViruses } from "../services/virusScan.js";

export const filesRouter = Router();

filesRouter.use(requireAuth);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

const UploadMetaSchema = z.object({
  visibility: z.enum(["private", "public"]).default("private"),
});

filesRouter.get("/", async (req, res) => {
  const user = getSessionUser(req)!;
  const files = await withTx(
    async (db) => {
      const { rows } = await db.query<{
        id: string;
        original_filename: string;
        content_type: string;
        bytes: string;
        visibility: string;
        created_at: string;
      }>(
        "SELECT id, original_filename, content_type, bytes, visibility, created_at FROM files WHERE deleted_at IS NULL ORDER BY created_at DESC"
      );
      return rows;
    },
    { tenantId: user.tenantId, userId: user.id }
  );
  res.json({ files });
});

filesRouter.post("/upload", upload.single("file"), async (req, res, next) => {
  try {
    const user = getSessionUser(req)!;
    const meta = UploadMetaSchema.parse(req.body ?? {});
    const f = req.file;
    if (!f) return res.status(400).json({ error: "file_required" });

    const allowed = ["image/", "video/", "application/pdf"];
    const okType = allowed.some((p) => (p.endsWith("/") ? f.mimetype.startsWith(p) : f.mimetype === p));
    if (!okType) return res.status(400).json({ error: "unsupported_file_type" });

    const sha256 = crypto.createHash("sha256").update(f.buffer).digest("hex");
    const scan = await scanBufferForViruses(f.buffer);
    if (!scan.clean) return res.status(400).json({ error: "virus_detected" });

    const resourceType = f.mimetype.startsWith("image/")
      ? "image"
      : f.mimetype.startsWith("video/")
        ? "video"
        : "raw";

    const uploaded = await uploadBuffer({
      buffer: f.buffer,
      folder: `tenant/${user.tenantId}`,
      resourceType,
    });

    const record = await withTx(
      async (db) => {
        const { rows } = await db.query<{ id: string }>(
          `
          INSERT INTO files (
            tenant_id, owner_id, visibility, original_filename, content_type, bytes,
            cloudinary_public_id, cloudinary_resource_type, sha256
          )
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
          RETURNING id
          `,
          [
            user.tenantId,
            user.id,
            meta.visibility,
            f.originalname,
            f.mimetype,
            uploaded.bytes,
            uploaded.public_id,
            uploaded.resource_type,
            sha256,
          ]
        );
        return rows[0]!;
      },
      { tenantId: user.tenantId, userId: user.id }
    );

    res.status(201).json({ file: { id: record.id, url: uploaded.secure_url } });
  } catch (e) {
    next(e);
  }
});

filesRouter.get("/:fileId/download", async (req, res) => {
  const user = getSessionUser(req)!;
  const fileId = req.params.fileId!;

  const result = await withTx(
    async (db) => {
      const { rows } = await db.query<{
        id: string;
        cloudinary_public_id: string;
        cloudinary_resource_type: "image" | "video" | "raw";
      }>("SELECT id, cloudinary_public_id, cloudinary_resource_type FROM files WHERE id = $1 AND deleted_at IS NULL", [fileId]);
      const file = rows[0];
      if (!file) return null;

      await db.query(
        "INSERT INTO file_downloads (tenant_id, file_id, user_id, ip, user_agent) VALUES ($1,$2,$3,$4,$5)",
        [user.tenantId, file.id, user.id, req.ip, req.get("user-agent") ?? null]
      );

      const url = signedDownloadUrl({
        publicId: file.cloudinary_public_id,
        resourceType: file.cloudinary_resource_type,
        expiresInSeconds: 60,
      });
      return { url };
    },
    { tenantId: user.tenantId, userId: user.id }
  );

  if (!result) return res.status(404).json({ error: "not_found" });
  res.json(result);
});

filesRouter.get("/:fileId/thumbnail", async (req, res) => {
  const user = getSessionUser(req)!;
  const fileId = req.params.fileId!;
  const size = Number(req.query.size ?? 256);
  const dim = Number.isFinite(size) && size > 0 && size <= 1024 ? Math.round(size) : 256;

  const result = await withTx(
    async (db) => {
      const { rows } = await db.query<{ cloudinary_public_id: string; cloudinary_resource_type: string }>(
        "SELECT cloudinary_public_id, cloudinary_resource_type FROM files WHERE id = $1 AND deleted_at IS NULL",
        [fileId]
      );
      const file = rows[0];
      if (!file) return null;
      if (file.cloudinary_resource_type !== "image") return { url: null as string | null };
      return { url: imageUrl({ publicId: file.cloudinary_public_id, width: dim, height: dim }) };
    },
    { tenantId: user.tenantId, userId: user.id }
  );

  if (!result) return res.status(404).json({ error: "not_found" });
  res.json(result);
});

filesRouter.delete("/:fileId", async (req, res) => {
  const user = getSessionUser(req)!;
  const fileId = req.params.fileId!;

  const ok = await withTx(
    async (db) => {
      const r = await db.query("UPDATE files SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL", [fileId]);
      return r.rowCount === 1;
    },
    { tenantId: user.tenantId, userId: user.id }
  );

  if (!ok) return res.status(404).json({ error: "not_found" });
  res.json({ ok: true });
});

