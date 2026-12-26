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
    NITRO_DEEPL_API_KEY: z
      .string()
      .min(1, "NITRO_DEEPL_API_KEY is required (create a DeepL API Free key at deepl.com/pro-api)"),
    NITRO_DEEPL_API_URL: z
      .union([
        z.literal(""),
        z.url({ protocol: /^https$/, error: "NITRO_DEEPL_API_URL must be an https URL" }),
      ])
      .optional(),
  })
  .safeParse(process.env);

if (!parsed.success) {
  console.error("Missing or invalid translation service environment variables:");
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join(".")}: ${issue.message}`);
  }
  process.exit(1);
}

console.log("Translation service environment validated.");
