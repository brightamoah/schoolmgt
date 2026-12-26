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

const parsed = z
  .object({
    NITRO_INTERNAL_SERVICE_TOKEN: z
      .string()
      .min(32, "NITRO_INTERNAL_SERVICE_TOKEN must be at least 32 characters (openssl rand -base64 32)"),
    NITRO_DATABASE_URL: z.string().url("NITRO_DATABASE_URL must be a valid Postgres URL"),
    NITRO_TWO_FACTOR_ENCRYPTION_KEY: z
      .string()
      .refine(
        value => value === "" || value.length >= 32,
        "NITRO_TWO_FACTOR_ENCRYPTION_KEY must be at least 32 characters (openssl rand -base64 32)",
      )
      .optional(),
    NITRO_NOTIFICATION_SERVICE_URL: z
      .string()
      .url("NITRO_NOTIFICATION_SERVICE_URL must be a valid URL"),
  })
  .safeParse(process.env);

if (!parsed.success) {
  console.error("Missing or invalid service environment variables:");
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join(".")}: ${issue.message}`);
  }
  process.exit(1);
}

if (!parsed.data.NITRO_TWO_FACTOR_ENCRYPTION_KEY) {
  console.warn("NITRO_TWO_FACTOR_ENCRYPTION_KEY is not set: two-step sign-in cannot be turned on.");
}

console.log("Service environment validated.");
