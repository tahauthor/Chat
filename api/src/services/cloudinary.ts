import { v2 as cloudinary } from "cloudinary";
import { config } from "../config.js";

const enabled = Boolean(config.CLOUDINARY_CLOUD_NAME && config.CLOUDINARY_API_KEY && config.CLOUDINARY_API_SECRET);

if (enabled) {
  cloudinary.config({
    cloud_name: config.CLOUDINARY_CLOUD_NAME,
    api_key: config.CLOUDINARY_API_KEY,
    api_secret: config.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

export function assertCloudinaryEnabled() {
  if (!enabled) throw new Error("cloudinary_not_configured");
}

export async function uploadBuffer(opts: {
  buffer: Buffer;
  folder: string;
  resourceType: "image" | "video" | "raw" | "auto";
  publicId?: string;
}) {
  assertCloudinaryEnabled();

  return await new Promise<{
    public_id: string;
    resource_type: string;
    bytes: number;
    format?: string;
    secure_url: string;
  }>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: opts.folder,
        resource_type: opts.resourceType,
        public_id: opts.publicId,
      },
      (err, result) => {
        if (err || !result) return reject(err ?? new Error("cloudinary_upload_failed"));
        resolve({
          public_id: result.public_id,
          resource_type: result.resource_type,
          bytes: result.bytes,
          format: result.format,
          secure_url: result.secure_url,
        });
      }
    );
    stream.end(opts.buffer);
  });
}

export function signedDownloadUrl(opts: { publicId: string; resourceType: "image" | "video" | "raw"; expiresInSeconds: number }) {
  assertCloudinaryEnabled();
  const expiresAt = Math.floor(Date.now() / 1000) + opts.expiresInSeconds;
  return cloudinary.url(opts.publicId, {
    resource_type: opts.resourceType,
    secure: true,
    sign_url: true,
    expires_at: expiresAt,
  });
}

export function imageUrl(opts: { publicId: string; width: number; height: number }) {
  assertCloudinaryEnabled();
  return cloudinary.url(opts.publicId, {
    resource_type: "image",
    secure: true,
    transformation: [{ width: opts.width, height: opts.height, crop: "fill", quality: "auto", fetch_format: "auto" }],
  });
}

