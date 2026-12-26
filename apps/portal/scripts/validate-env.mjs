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

const envSchema = z.object({
  NUXT_APP_SECRET: z
    .string()
    .min(32, "NUXT_APP_SECRET must be at least 32 characters (openssl rand -base64 32)"),
  NUXT_INTERNAL_SERVICE_TOKEN: z
    .string()
    .min(32, "NUXT_INTERNAL_SERVICE_TOKEN must match NITRO_INTERNAL_SERVICE_TOKEN in the services"),
  NUXT_TENANT_SERVICE_URL: z.url("NUXT_TENANT_SERVICE_URL must be a valid URL"),
  NUXT_ACADEMIC_SERVICE_URL: z.url("NUXT_ACADEMIC_SERVICE_URL must be a valid URL"),
  NUXT_IDENTITY_SERVICE_URL: z.url("NUXT_IDENTITY_SERVICE_URL must be a valid URL"),
  NUXT_NOTIFICATION_SERVICE_URL: z
    .url("NUXT_NOTIFICATION_SERVICE_URL must be a valid URL"),
  NUXT_TRANSLATION_SERVICE_URL: z
    .url("NUXT_TRANSLATION_SERVICE_URL must be a valid URL"),
  NUXT_PUBLIC_I18N_BASE_URL: z
    .url("NUXT_PUBLIC_I18N_BASE_URL must be a valid URL")
    .optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Missing or invalid environment variables:");
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join(".")}: ${issue.message}`);
  }
  process.exit(1);
}

console.log("Portal environment validated.");
