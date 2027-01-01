import { sql } from "drizzle-orm";
import { index } from "drizzle-orm/pg-core";
import { consolePolicy, platformSchema } from "./schema";

/** Mirrors `consoleActionSchema` in `@athena/contracts`. */
export const consoleActionEnum = platformSchema.enum("console_action", [
  "signed_in",
  "sign_in_refused",
  "code_refused",
  "password_set",
  "member_invited",
  "member_role_changed",
  "member_removed",
  "school_created",
  "school_invited",
  "school_modules",
  "school_suspended",
  "school_reopened",
  "request_approved",
  "request_declined",
]);

/** What happened in the console. Append-only: the runtime role may only read and add. */
export const consoleEvents = platformSchema.table(
  "events",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    action: consoleActionEnum().notNull(),
    /** By value, with no foreign key: the record must outlive the account. */
    operatorId: t.uuid(),
    operatorName: t.text(),
    subject: t.text(),
    ip: t.text(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  table => [
    index("platform_events_time_idx").on(table.createdAt),
    consolePolicy(),
  ],
);
