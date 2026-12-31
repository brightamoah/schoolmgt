import { z } from "zod";
import {
  apiEnvelopeSchema,
  isoDateSchema,
  paginatedSchema,
  paginationQuerySchema,
  tenantScopeSchema,
  uuidV7Schema,
} from "../common";
import { learnerAudienceSchema } from "../student/audience";
import { optionalChangeField } from "../system/deviceChange";
import { billingContextSchema, feeCategorySchema, feeLineSchema } from "./fees";
import { minorAmountSchema, positiveMinorAmountSchema } from "./money";

/** Worked out from the stored status, the balance and the due date. */
export const invoiceStateSchema = z.enum([
  "unpaid",
  "part_paid",
  "paid",
  "overdue",
  "cancelled",
]);
export type InvoiceState = z.infer<typeof invoiceStateSchema>;

export function invoiceState(
  invoice: { status: "issued" | "cancelled"; paidMinor: number; balanceMinor: number; dueOn: string },
  today: string,
): InvoiceState {
  if (invoice.status === "cancelled") return "cancelled";
  if (invoice.balanceMinor <= 0) return "paid";
  if (invoice.dueOn < today) return "overdue";
  return invoice.paidMinor > 0
    ? "part_paid"
    : "unpaid";
}

export const billedLearnerSchema = z.object({
  id: uuidV7Schema,
  name: z.string(),
  admission_number: z.string(),
  class_name: z.string().nullable(),
});
export type BilledLearner = z.infer<typeof billedLearnerSchema>;

export const invoiceLineSchema = z.object({
  id: uuidV7Schema,
  kind: z.enum(["charge", "discount"]),
  category: feeCategorySchema,
  description: z.string(),
  amount_minor: positiveMinorAmountSchema,
});

export const invoiceSchema = z.object({
  id: uuidV7Schema,
  institution_id: uuidV7Schema,
  invoice_number: z.string(),
  title: z.string(),
  currency: z.string().length(3),
  issued_on: isoDateSchema,
  due_on: isoDateSchema,
  state: invoiceStateSchema,
  total_minor: minorAmountSchema,
  paid_minor: minorAmountSchema,
  balance_minor: minorAmountSchema,
  cancel_reason: z.string().nullable(),
  learner: billedLearnerSchema,
});
export type Invoice = z.infer<typeof invoiceSchema>;

export const invoiceDetailSchema = invoiceSchema.extend({
  lines: z.array(invoiceLineSchema),
});
export type InvoiceDetail = z.infer<typeof invoiceDetailSchema>;

export const invoiceDetailResponseSchema = apiEnvelopeSchema(invoiceDetailSchema);
/** `repeated`: a device had already sent this invoice. */
export const savedInvoiceResponseSchema = invoiceDetailResponseSchema.extend({
  repeated: z.boolean(),
});

export const invoiceListResponseSchema = paginatedSchema(invoiceSchema);
export type InvoiceListResponse = z.infer<typeof invoiceListResponseSchema>;

export const invoiceFilterSchema = z.enum([
  "all",
  "open",
  "overdue",
  "paid",
  "cancelled",
]);
export type InvoiceFilter = z.infer<typeof invoiceFilterSchema>;

export const invoiceListQuerySchema = paginationQuerySchema.extend({
  institution_id: uuidV7Schema,
  state: invoiceFilterSchema.default("all"),
  search: z.string().trim().max(120).optional(),
  class_group_id: uuidV7Schema.optional(),
});
export const invoiceListWithTenantQuerySchema = invoiceListQuerySchema.extend({
  ...tenantScopeSchema.shape,
  today: isoDateSchema,
});
export type InvoiceListWithTenantQuery = z.infer<typeof invoiceListWithTenantQuerySchema>;

/** An invoice for one learner: late admission, a lost book, a trip. */
export const createInvoiceRequestSchema = z.object({
  /** Made on the device, for an invoice prepared without internet. */
  id: uuidV7Schema.optional(),
  ...optionalChangeField,
  institution_id: uuidV7Schema,
  learner_id: uuidV7Schema,
  title: z.string().trim().min(2).max(80),
  due_on: isoDateSchema,
  lines: z
    .array(z.object({
      category: feeCategorySchema,
      description: z.string().trim().min(1).max(120),
      amount_minor: positiveMinorAmountSchema,
    }))
    .min(1)
    .max(40),
});
export type CreateInvoiceRequest = z.infer<typeof createInvoiceRequestSchema>;
export const createInvoiceWithContextRequestSchema = createInvoiceRequestSchema.extend(billingContextSchema.shape);

/** The same invoice for many learners: a trip, an exam fee, a uniform. */
export const bulkInvoiceRequestSchema = z.object({
  institution_id: uuidV7Schema,
  audience: learnerAudienceSchema,
  title: z.string().trim().min(2).max(80),
  due_on: isoDateSchema,
  lines: z.array(feeLineSchema).min(1).max(40),
  /** Leaves out learners who already have an open or paid invoice with this title. */
  skip_repeated: z.boolean().default(true),
  dry_run: z.boolean().default(false),
});
export type BulkInvoiceRequest = z.infer<typeof bulkInvoiceRequestSchema>;
export const bulkInvoiceWithContextRequestSchema = bulkInvoiceRequestSchema.extend(billingContextSchema.shape);

const reasonSchema = z.string().trim().min(3).max(240);

export const cancelInvoiceRequestSchema = z.object({ institution_id: uuidV7Schema, reason: reasonSchema });
export const cancelInvoiceWithContextRequestSchema = cancelInvoiceRequestSchema.extend(billingContextSchema.shape);

export const discountInvoiceRequestSchema = z.object({
  institution_id: uuidV7Schema,
  amount_minor: positiveMinorAmountSchema,
  reason: reasonSchema.max(120),
});
export const discountInvoiceWithContextRequestSchema = discountInvoiceRequestSchema.extend(billingContextSchema.shape);

/** Invoices changed in one request. */
export const MAX_BULK_INVOICES = 200;
const invoiceIdsSchema = z.array(uuidV7Schema).min(1).max(MAX_BULK_INVOICES).transform(ids => [
  ...new Set(ids),
]);

export const bulkCancelInvoicesRequestSchema = z.object({
  institution_id: uuidV7Schema,
  invoice_ids: invoiceIdsSchema,
  reason: reasonSchema,
});
export const bulkCancelInvoicesWithContextRequestSchema = bulkCancelInvoicesRequestSchema.extend(billingContextSchema.shape);

/** The same amount off every invoice, or a share of what each one still charges. */
export const bulkDiscountInvoicesRequestSchema = z.object({
  institution_id: uuidV7Schema,
  invoice_ids: invoiceIdsSchema,
  discount: z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("amount"),
      amount_minor: positiveMinorAmountSchema,
    }),
    z.object({
      kind: z.literal("percent"),
      percent: z.number().min(1).max(100),
    }),
  ]),
  reason: reasonSchema.max(120),
});
export type BulkDiscount = z.infer<typeof bulkDiscountInvoicesRequestSchema>["discount"];
export const bulkDiscountInvoicesWithContextRequestSchema = bulkDiscountInvoicesRequestSchema.extend(billingContextSchema.shape);

export const bulkInvoiceChangeResponseSchema = apiEnvelopeSchema(z.object({
  changed: z.number().int().nonnegative(),
  /** Already cancelled, or a discount larger than the invoice. */
  skipped: z.number().int().nonnegative(),
}));
export type BulkInvoiceChange = z.infer<typeof bulkInvoiceChangeResponseSchema>["data"];
