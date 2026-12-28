import type { SQL } from "drizzle-orm";
import { sql } from "drizzle-orm";
import { pgPolicy, snakeCase } from "drizzle-orm/pg-core";

/** The owner console: who runs the system, and the schools that ask to join. It belongs to no school. */
export const platformSchema = snakeCase.schema("platform");

const inConsole: SQL = sql`current_setting('app.console', true) = 'on'`;

/** Rows exist only inside `withConsole`, so a query made for a school never sees them. */
export function consolePolicy() {
  return pgPolicy("console_only", {
    as: "permissive",
    for: "all",
    using: inConsole,
    withCheck: inConsole,
  });
}
