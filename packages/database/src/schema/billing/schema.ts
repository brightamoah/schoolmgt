import { snakeCase } from "drizzle-orm/pg-core";

/**
 * School fees: fee structures, invoices, payments and receipts. Served by academic-service until a
 * dedicated billing-service exists. Every amount is a whole number of the currency's smallest unit
 * (pesewas, cents), so sums never lose a fraction. Money rows are never deleted: invoices are
 * cancelled and payments reversed, both with a reason.
 */
export const billingSchema = snakeCase.schema("billing");

export const feeCategoryEnum = billingSchema.enum("fee_category", [
  "tuition",
  "admission",
  "boarding",
  "feeding",
  "transport",
  "examination",
  "books",
  "uniform",
  "association",
  "facilities",
  "other",
]);

/** Which learners a fee applies to. */
export const feeAudienceEnum = billingSchema.enum("fee_audience", ["all", "day", "boarding"]);

export const invoiceStatusEnum = billingSchema.enum("invoice_status", ["issued", "cancelled"]);

export const invoiceLineKindEnum = billingSchema.enum("invoice_line_kind", ["charge", "discount"]);

export const paymentMethodEnum = billingSchema.enum("payment_method", [
  "cash",
  "mobile_money",
  "bank_transfer",
  "bank_deposit",
  "card",
  "cheque",
  "other",
]);

export const paymentStatusEnum = billingSchema.enum("payment_status", ["recorded", "reversed"]);

export const billingNumberKindEnum = billingSchema.enum("number_kind", [
  "admission",
  "application",
  "staff",
  "invoice",
  "receipt",
]);

/** When counting starts again at 1. */
export const numberResetEnum = billingSchema.enum("number_reset", ["yearly", "never"]);

export const invoiceLayoutEnum = billingSchema.enum("invoice_layout", [
  "classic",
  "banner",
  "centered",
  "modern",
]);

export const paperSizeEnum = billingSchema.enum("paper_size", ["a4", "a5", "letter"]);

export const receiptPaperSizeEnum = billingSchema.enum("receipt_paper_size", [
  "a5",
  "a6",
  "thermal_80",
  "a4",
  "letter",
]);
