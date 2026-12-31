import { sql } from "drizzle-orm";
import { index, uniqueIndex } from "drizzle-orm/pg-core";
import { schoolScopePolicy, tenantIsolationPolicy } from "../shared/tenantIsolation";
import { payments } from "./payments";
import { billingSchema } from "./schema";

/**
 * Receipt numbers set aside for a device that collects money without internet. A number belongs to the
 * person who reserved it. Rows are never deleted, so a number nobody used can still be explained.
 */
export const reservedReceipts = billingSchema.table(
  "reserved_receipts",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    receiptNumber: t.text().notNull(),
    /** Made on the device; tells one person's devices apart. */
    deviceId: t.uuid().notNull(),
    reservedBy: t.uuid().notNull(),
    /** The date the number was made for: its year or month may be part of it. */
    reservedOn: t.date().notNull(),
    /** Null until a payment has used it. */
    paymentId: t.uuid().references(() => payments.id, { onDelete: "restrict" }),
    /** The device gave it back unused, or was cleared. */
    releasedAt: t.timestamp({ withTimezone: true }),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  table => [
    uniqueIndex("billing_reserved_receipts_number_unique").on(table.tenantId, table.institutionId, table.receiptNumber),
    uniqueIndex("billing_reserved_receipts_payment_unique").on(table.paymentId),
    index("billing_reserved_receipts_device_idx").on(table.tenantId, table.reservedBy, table.deviceId),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

export type ReservedReceipt = typeof reservedReceipts.$inferSelect;
