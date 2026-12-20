import type { Database } from "@athena/database";
import type { H3Event } from "h3";
import { resolveDatabase } from "@athena/database";
import { createError } from "h3";
import { useRuntimeConfig } from "nitropack/runtime";

/**
 * Request-scoped on Workers (closed through waitUntil), process-wide pool in Node dev.
 * See `resolveDatabase` in @athena/database.
 */
export function getDatabase(event: H3Event): Database {
  const configuredUrl = useRuntimeConfig(event)["databaseUrl"];

  const db = resolveDatabase({
    hyperdriveConnectionString: event.context.cloudflare?.env?.HYPERDRIVE?.connectionString,
    connectionString: typeof configuredUrl === "string"
      ? configuredUrl
      : undefined,
    waitUntil: promise => event.waitUntil(promise),
  });

  if (!db) {
    throw createError({
      statusCode: 500,
      statusMessage: "DATABASE_URL_NOT_CONFIGURED",
      message:
        "No Postgres connection string is configured. Set NITRO_DATABASE_URL or bind HYPERDRIVE.",
    });
  }

  return db;
}
