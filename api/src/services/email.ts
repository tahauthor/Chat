import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import handlebars from "handlebars";
import nodemailer from "nodemailer";
import { config, isProd } from "../config.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function renderTemplate(templateName: string, vars: Record<string, unknown>) {
  const templatePath = path.resolve(__dirname, "../../templates/email", `${templateName}.hbs`);
  const raw = await fs.readFile(templatePath, "utf-8");
  return handlebars.compile(raw)(vars);
}

function getTransport() {
  if (!config.SMTP_HOST) return null;
  return nodemailer.createTransport({
    host: config.SMTP_HOST,
    port: config.SMTP_PORT,
    secure: Boolean(config.SMTP_SECURE),
    auth: config.SMTP_USER ? { user: config.SMTP_USER, pass: config.SMTP_PASS } : undefined,
  });
}

export async function sendEmail(opts: { to: string; subject: string; html: string }) {
  const transport = getTransport();
  if (!transport) {
    console.log("[email:dev]", { ...opts, html: opts.html.slice(0, 200) + "..." });
    return { delivered: !isProd };
  }

  await transport.sendMail({
    from: config.EMAIL_FROM,
    to: opts.to,
    subject: opts.subject,
    html: opts.html,
  });

  return { delivered: true };
}

export async function sendPasswordResetEmail(opts: { to: string; resetUrl: string; minutes: number }) {
  const html = await renderTemplate("password_reset", { resetUrl: opts.resetUrl, minutes: opts.minutes });
  return await sendEmail({ to: opts.to, subject: "Reset your password", html });
}

