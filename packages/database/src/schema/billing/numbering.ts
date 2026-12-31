import { sql } from "drizzle-orm";
import { check, uniqueIndex } from "drizzle-orm/pg-core";
import { schoolScopePolicy, tenantIsolationPolicy } from "../shared/tenantIsolation";
import { billingNumberKindEnum, billingSchema, numberResetEnum } from "./schema";

/** How a school numbers its records (admissions, applications, staff IDs, invoices, receipts). A missing row means the default format. */
export const numberFormats = billingSchema.table(
  "number_formats",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    kind: billingNumberKindEnum().notNull(),
    /** Text with tokens such as `{YEAR}`; `formatDocumentNumber` in contracts fills them in. */
    pattern: t.text().notNull(),
    digits: t.smallint().notNull(),
    reset: numberResetEnum().notNull(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    uniqueIndex("billing_number_formats_unique").on(table.tenantId, table.institutionId, table.kind),
    check("billing_number_formats_pattern_check", sql`position('{NUMBER}' in ${table.pattern}) > 0`),
    check("billing_number_formats_digits_check", sql`${table.digits} between 1 and 8`),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);
