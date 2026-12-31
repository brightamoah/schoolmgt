import type { Database } from "@athena/database";
import type { H3Event } from "nitro/h3";
import { forSchools, resolveDatabase } from "@athena/database";
import { parseSchoolScope, SCHOOL_SCOPE_HEADER } from "@athena/platform";
import { HTTPError } from "nitro";
import { useRuntimeConfig } from "nitro/runtime-config";
import { getBindings } from "./bindings";

/**
 * Request-scoped on Workers (dropped when the request ends), one pool for the whole process in Node dev.
 * See `resolveDatabase` in @athena/database.
 */
export function getDatabase(event: H3Event): Database {
  const configuredUrl = useRuntimeConfig()["databaseUrl"];

  const db = resolveDatabase({
    hyperdriveConnectionString: getBindings(event).HYPERDRIVE?.connectionString,
    connectionString: typeof configuredUrl === "string"
      ? configuredUrl
      : undefined,
  });

  if (!db) {
    throw new HTTPError({
      status: 500,
      statusText: "DATABASE_URL_NOT_CONFIGURED",
      message:
        "No Postgres connection string is configured. Set NITRO_DATABASE_URL or bind HYPERDRIVE.",
    });
  }

  // What the person behind this request may see; row-level security does the rest.
  return forSchools(db, parseSchoolScope(event.req.headers.get(SCHOOL_SCOPE_HEADER)));
}
