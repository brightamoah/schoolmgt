import { sql } from "drizzle-orm";
import { check, uniqueIndex } from "drizzle-orm/pg-core";
import { schoolScopePolicy, tenantIsolationPolicy } from "../shared/tenantIsolation";
import { billingSchema, invoiceLayoutEnum, paperSizeEnum, receiptPaperSizeEnum } from "./schema";

/** How one institution's invoices look. A missing row means the default design. */
export const invoiceDesigns = billingSchema.table(
  "invoice_designs",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    layout: invoiceLayoutEnum().notNull().default("classic"),
    paperSize: paperSizeEnum().notNull().default("a4"),
    receiptPaperSize: receiptPaperSizeEnum().notNull().default("a5"),
    /** `#rrggbb`; null follows the school's own colour. */
    accentColor: t.text(),
    /** Colours of paid and owed amounts; null is the default green and red. */
    paidColor: t.text(),
    balanceColor: t.text(),
    showLogo: t.boolean().notNull().default(true),
    showContact: t.boolean().notNull().default(true),
    showBalance: t.boolean().notNull().default(true),
    heading: t.text(),
    paymentInstructions: t.text(),
    footerNote: t.text(),
    signatureLabel: t.text(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    uniqueIndex("billing_invoice_designs_institution_unique").on(table.tenantId, table.institutionId),
    check("billing_invoice_designs_accent_check", sql`${table.accentColor} is null or ${table.accentColor} ~ '^#[0-9a-f]{6}$'`),
    check(
      "billing_invoice_designs_amount_colors_check",
      sql`(${table.paidColor} is null or ${table.paidColor} ~ '^#[0-9a-f]{6}$') and (${table.balanceColor} is null or ${table.balanceColor} ~ '^#[0-9a-f]{6}$')`,
    ),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

export type InvoiceDesignRow = typeof invoiceDesigns.$inferSelect;
