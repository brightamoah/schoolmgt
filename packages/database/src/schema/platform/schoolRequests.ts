import { sql } from "drizzle-orm";
import { index } from "drizzle-orm/pg-core";
import { localeEnum } from "../tenant/tenants";
import { operators } from "./operators";
import { consolePolicy, platformSchema } from "./schema";

export const schoolRequestStatusEnum = platformSchema.enum("school_request_status", [
  /** Sent, but the email address is not confirmed. Not shown in the console, and deleted after a few days. */
  "unconfirmed",
  "pending",
  "approved",
  "declined",
]);

/** A school that asks to join. Nothing exists for it until someone in the console approves. */
export const schoolRequests = platformSchema.table(
  "school_requests",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    status: schoolRequestStatusEnum().notNull().default("unconfirmed"),
    name: t.text().notNull(),
    slug: t.text().notNull(),
    countryCode: t.text().notNull(),
    timezone: t.text().notNull(),
    defaultLocale: localeEnum().notNull().default("en"),
    adminName: t.text().notNull(),
    /** Lower-cased email address. */
    adminEmail: t.text().notNull(),
    phone: t.text(),
    note: t.text(),
    /** SHA-256 of the emailed confirmation token. */
    tokenHash: t.text().notNull().unique(),
    confirmedAt: t.timestamp({ withTimezone: true }),
    decidedByOperatorId: t.uuid().references(() => operators.id, { onDelete: "set null" }),
    /** By value, so it stays readable after the person left. */
    decidedByName: t.text(),
    decidedAt: t.timestamp({ withTimezone: true }),
    declineReason: t.text(),
    /** The school that was created, by value. */
    schoolId: t.uuid(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  table => [
    index("platform_school_requests_status_idx").on(table.status, table.createdAt),
    index("platform_school_requests_email_idx").on(table.adminEmail, table.createdAt),
    consolePolicy(),
  ],
);

export type SchoolRequestRow = typeof schoolRequests.$inferSelect;
