import dotenv from "dotenv";
import { z } from "zod";

dotenv.config({ path: process.env.DOTENV_CONFIG_PATH });
dotenv.config();

const Bool = z
  .string()
  .transform((v) => v === "true")
  .or(z.boolean());

const ConfigSchema = z.object({
  APP_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_ORIGIN: z.string().url().default("http://localhost:5173"),
  API_ORIGIN: z.string().url().default("http://localhost:4000"),

  DATABASE_URL: z.string().min(1).default("postgres://app:app@localhost:5432/app"),

  SESSION_SECRET: z.string().min(32).default("dev_only_replace_me_with_32+_bytes_random"),
  SESSION_COOKIE_NAME: z.string().min(1).default("sid"),
  SESSION_TTL_SECONDS: z.coerce.number().int().positive().default(60 * 60 * 24 * 7),
  CSRF_HEADER_NAME: z.string().min(1).default("x-csrf-token"),

  OAUTH_CALLBACK_BASE_URL: z.string().url().default("http://localhost:4000"),
  OAUTH_GOOGLE_CLIENT_ID: z.string().optional(),
  OAUTH_GOOGLE_CLIENT_SECRET: z.string().optional(),
  OAUTH_GITHUB_CLIENT_ID: z.string().optional(),
  OAUTH_GITHUB_CLIENT_SECRET: z.string().optional(),
  OAUTH_FACEBOOK_APP_ID: z.string().optional(),
  OAUTH_FACEBOOK_APP_SECRET: z.string().optional(),

  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: Bool.default(false),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  EMAIL_FROM: z.string().default("no-reply@example.com"),

  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  STRIPE_PUBLISHABLE_KEY: z.string().optional(),
  STRIPE_PLATFORM_COMMISSION_BPS: z.coerce.number().int().min(0).max(10_000).default(500),
  STRIPE_CONNECT_PLATFORM_ACCOUNT_ID: z.string().optional(),

  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),

  VAPID_SUBJECT: z.string().optional(),
  VAPID_PUBLIC_KEY: z.string().optional(),
  VAPID_PRIVATE_KEY: z.string().optional(),

  REDIS_URL: z.string().optional(),
});

export type AppConfig = z.infer<typeof ConfigSchema>;

export const config: AppConfig = ConfigSchema.parse(process.env);

export const isProd = config.APP_ENV === "production";

if (isProd) {
  // Hard fail in production if secrets are not set properly.
  if (config.SESSION_SECRET.startsWith("dev_only_")) {
    throw new Error("SESSION_SECRET must be set in production");
  }
}

