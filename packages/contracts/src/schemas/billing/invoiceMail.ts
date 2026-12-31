import { z } from "zod";
import { apiEnvelopeSchema, isoDateSchema, optionalTextSchema, tenantScopeSchema, uuidV7Schema } from "../common";
import { invoiceDesignSchema } from "./designs";
import { mailLogoSchema, mailRecipientSchema, MAX_EMAIL_DOCUMENTS } from "./documentMail";
import { invoiceDetailSchema, invoiceFilterSchema } from "./invoices";

/** Chosen invoices, or everything the list shows with its filters. Cancelled ones are never sent. */
export const invoiceSelectionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("chosen"),
    invoice_ids: z.array(uuidV7Schema).min(1).max(MAX_EMAIL_DOCUMENTS).transform(ids => [
      ...new Set(ids),
    ]),
  }),
  z.object({
    kind: z.literal("matching"),
    state: invoiceFilterSchema.default("all"),
    search: z.string().trim().max(120).optional(),
    class_group_id: uuidV7Schema.optional(),
  }),
]);
export type InvoiceSelection = z.input<typeof invoiceSelectionSchema>;

export const previewInvoiceMailRequestSchema = z.object({
  institution_id: uuidV7Schema,
  selection: invoiceSelectionSchema,
});
export const emailInvoicesRequestSchema = previewInvoiceMailRequestSchema.extend({
  /** A few words of the school above the invoice. */
  note: optionalTextSchema(500),
  /** For the PDF. The browser prepares it, because servers cannot convert every image format. */
  logo: mailLogoSchema.nullish().transform(value => value ?? null),
});

/** Academic: the invoices with everyone who should get them. */
export const invoiceMailWithTenantRequestSchema = previewInvoiceMailRequestSchema.extend({
  ...tenantScopeSchema.shape,
  today: isoDateSchema,
});
export const invoiceMailItemSchema = z.object({
  invoice: invoiceDetailSchema,
  recipients: z.array(mailRecipientSchema),
});
export type InvoiceMailItem = z.infer<typeof invoiceMailItemSchema>;
export const invoiceMailResponseSchema = apiEnvelopeSchema(z.object({
  items: z.array(invoiceMailItemSchema),
  design: invoiceDesignSchema,
  /** Everything that matches, which can be more than `items`. */
  total: z.number().int().nonnegative(),
}));
