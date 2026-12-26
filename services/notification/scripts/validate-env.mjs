import { existsSync, readFileSync } from "node:fs";
import { z } from "zod";

if (existsSync(".env")) {
  for (const line of readFileSync(".env", "utf8").split(/\r?\n/)) {
    const equals = line.indexOf("=");
    if (equals === -1) continue;

    const key = line.slice(0, equals).trim();
    if (!/^[A-Z0-9_]+$/.test(key)) continue;

    const value = line
      .slice(equals + 1)
      .trim()
      .replace(/^["']|["']$/g, "");

    if (process.env[key] === undefined) process.env[key] = value;
  }
}

const optionalEmail = z.union([
  z.literal(""),
  z.string().email("must be a valid email"),
]).optional();

const parsed = z
  .object({
    NITRO_INTERNAL_SERVICE_TOKEN: z
      .string()
      .min(32, "NITRO_INTERNAL_SERVICE_TOKEN must be at least 32 characters (openssl rand -base64 32)"),
    NITRO_DATABASE_URL: z.string().url("NITRO_DATABASE_URL must be a valid Postgres URL"),
    NITRO_MAIL_ENCRYPTION_KEY: z
      .string()
      .min(32, "NITRO_MAIL_ENCRYPTION_KEY must be at least 32 characters"),
    NITRO_DEFAULT_SMTP_HOST: z.string().min(1, "NITRO_DEFAULT_SMTP_HOST is required"),
    NITRO_DEFAULT_SMTP_PORT: z.coerce
      .number()
      .int()
      .min(1)
      .max(65_535, "NITRO_DEFAULT_SMTP_PORT must be a valid port"),
    NITRO_DEFAULT_SMTP_USER: z.string().min(1, "NITRO_DEFAULT_SMTP_USER is required"),
    NITRO_DEFAULT_SMTP_PASSWORD: z.string().min(1, "NITRO_DEFAULT_SMTP_PASSWORD is required"),
    NITRO_DEFAULT_MAIL_FROM_EMAIL: z
      .string()
      .email("NITRO_DEFAULT_MAIL_FROM_EMAIL must be a valid email"),
    NITRO_DEFAULT_MAIL_FROM_ACCOUNT: optionalEmail,
    NITRO_DEFAULT_MAIL_FROM_INVITATION: optionalEmail,
    NITRO_DEFAULT_MAIL_FROM_ADMISSIONS: optionalEmail,
    NITRO_DEFAULT_MAIL_REPLY_TO: optionalEmail,
  })
  .safeParse(process.env);

if (!parsed.success) {
  console.error("Missing or invalid notification service environment variables:");
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join(".")}: ${issue.message}`);
  }
  process.exit(1);
}

console.log("Notification service environment validated.");
