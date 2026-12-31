import { sql } from "drizzle-orm";
import { check, index, uniqueIndex } from "drizzle-orm/pg-core";
import { academicYears } from "../academic/calendar";
import { schoolScopePolicy, tenantIsolationPolicy } from "../shared/tenantIsolation";
import { learners } from "../student/learners";
import { feeStructures } from "./fees";
import {
  billingNumberKindEnum,
  billingSchema,
  feeCategoryEnum,
  invoiceLineKindEnum,
  invoiceStatusEnum,
} from "./schema";

export const invoices = billingSchema.table(
  "invoices",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    learnerId: t.uuid().notNull().references(() => learners.id, { onDelete: "restrict" }),
    /** Null for an invoice written for one learner. */
    feeStructureId: t.uuid().references(() => feeStructures.id, { onDelete: "restrict" }),
    academicYearId: t.uuid().references(() => academicYears.id, { onDelete: "restrict" }),
    invoiceNumber: t.text().notNull(),
    title: t.text().notNull(),
    currency: t.text().notNull(),
    issuedOn: t.date().notNull(),
    dueOn: t.date().notNull(),
    status: invoiceStatusEnum().notNull().default("issued"),
    totalMinor: t.bigint({ mode: "number" }).notNull(),
    /** Sum of the payment allocations; always changed together with them. */
    paidMinor: t.bigint({ mode: "number" }).notNull().default(0),
    balanceMinor: t.bigint({ mode: "number" }).notNull().generatedAlwaysAs(sql`total_minor - paid_minor`),
    issuedBy: t.uuid().notNull(),
    cancelledAt: t.timestamp({ withTimezone: true }),
    cancelledBy: t.uuid(),
    cancelReason: t.text(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    uniqueIndex("billing_invoices_number_unique").on(table.tenantId, table.institutionId, table.invoiceNumber),
    // Issuing the same fees twice never bills a learner twice.
    uniqueIndex("billing_invoices_structure_learner_unique")
      .on(table.tenantId, table.feeStructureId, table.learnerId)
      .where(sql`${table.status} = 'issued'`),
    index("billing_invoices_learner_idx").on(table.tenantId, table.learnerId, table.dueOn),
    index("billing_invoices_institution_idx").on(table.tenantId, table.institutionId, table.status, table.dueOn),
    check("billing_invoices_amounts_check", sql`${table.totalMinor} >= 0 and ${table.paidMinor} between 0 and ${table.totalMinor}`),
    check("billing_invoices_due_check", sql`${table.dueOn} >= ${table.issuedOn}`),
    check(
      "billing_invoices_cancelled_check",
      sql`${table.status} = 'issued' or (${table.cancelReason} is not null and ${table.paidMinor} = 0)`,
    ),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

/** Charges and discounts. A discount's amount is stored as a positive number and subtracted. */
export const invoiceLines = billingSchema.table(
  "invoice_lines",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    invoiceId: t.uuid().notNull().references(() => invoices.id, { onDelete: "restrict" }),
    kind: invoiceLineKindEnum().notNull().default("charge"),
    category: feeCategoryEnum().notNull(),
    description: t.text().notNull(),
    amountMinor: t.bigint({ mode: "number" }).notNull(),
    createdBy: t.uuid().notNull(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  table => [
    index("billing_invoice_lines_invoice_idx").on(table.tenantId, table.invoiceId),
    check("billing_invoice_lines_amount_check", sql`${table.amountMinor} > 0`),
    tenantIsolationPolicy(table.tenantId),
  ],
);

/** Per-school, per-year counters behind invoice and receipt numbers. */
export const billingCounters = billingSchema.table(
  "number_counters",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    kind: billingNumberKindEnum().notNull(),
    /** 0 for numbers that never start again. */
    year: t.smallint().notNull(),
    lastValue: t.integer().notNull().default(0),
  }),
  table => [
    uniqueIndex("billing_number_counters_unique").on(table.tenantId, table.institutionId, table.kind, table.year),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

export type Invoice = typeof invoices.$inferSelect;
export type InvoiceLine = typeof invoiceLines.$inferSelect;
