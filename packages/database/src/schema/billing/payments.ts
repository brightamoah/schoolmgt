import { sql } from "drizzle-orm";
import { check, index, uniqueIndex } from "drizzle-orm/pg-core";
import { schoolScopePolicy, tenantIsolationPolicy } from "../shared/tenantIsolation";
import { learners } from "../student/learners";
import { invoices } from "./invoices";
import { billingSchema, paymentMethodEnum, paymentStatusEnum } from "./schema";

/** Money received for a learner. What the invoices do not use stays as credit. */
export const payments = billingSchema.table(
  "payments",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    learnerId: t.uuid().notNull().references(() => learners.id, { onDelete: "restrict" }),
    receiptNumber: t.text().notNull(),
    /** Chosen by the browser, so a repeated submit records the payment once. */
    requestId: t.uuid().notNull(),
    currency: t.text().notNull(),
    amountMinor: t.bigint({ mode: "number" }).notNull(),
    method: paymentMethodEnum().notNull(),
    /** Mobile money transaction id, bank slip or cheque number. */
    reference: t.text(),
    paidBy: t.text(),
    note: t.text(),
    receivedOn: t.date().notNull(),
    receivedBy: t.uuid().notNull(),
    status: paymentStatusEnum().notNull().default("recorded"),
    reversedAt: t.timestamp({ withTimezone: true }),
    reversedBy: t.uuid(),
    reversalReason: t.text(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  table => [
    uniqueIndex("billing_payments_receipt_unique").on(table.tenantId, table.institutionId, table.receiptNumber),
    uniqueIndex("billing_payments_request_unique").on(table.tenantId, table.requestId),
    index("billing_payments_learner_idx").on(table.tenantId, table.learnerId, table.receivedOn),
    index("billing_payments_institution_idx").on(table.tenantId, table.institutionId, table.receivedOn),
    check("billing_payments_amount_check", sql`${table.amountMinor} > 0`),
    check("billing_payments_reversed_check", sql`${table.status} = 'recorded' or ${table.reversalReason} is not null`),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

/** Which invoices a payment settled. */
export const paymentAllocations = billingSchema.table(
  "payment_allocations",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    paymentId: t.uuid().notNull().references(() => payments.id, { onDelete: "restrict" }),
    invoiceId: t.uuid().notNull().references(() => invoices.id, { onDelete: "restrict" }),
    amountMinor: t.bigint({ mode: "number" }).notNull(),
  }),
  table => [
    uniqueIndex("billing_payment_allocations_unique").on(table.tenantId, table.paymentId, table.invoiceId),
    index("billing_payment_allocations_invoice_idx").on(table.tenantId, table.invoiceId),
    check("billing_payment_allocations_amount_check", sql`${table.amountMinor} > 0`),
    tenantIsolationPolicy(table.tenantId),
  ],
);

export type Payment = typeof payments.$inferSelect;
export type PaymentAllocation = typeof paymentAllocations.$inferSelect;
