import { z } from "zod";
import { apiEnvelopeSchema, isoDateSchema, optionalTextSchema, tenantScopeSchema, uuidV7Schema } from "../common";
import { invoiceDesignSchema } from "./designs";
import { invoiceDetailSchema, invoiceFilterSchema } from "./invoices";

/** Invoices emailed in one go; a larger school sends class by class. */
export const MAX_EMAIL_INVOICES = 500;
/** The logo as a small JPEG in base64, about 90 KB of image. */
export const MAX_MAIL_LOGO = 120_000;
export const mailLogoSchema = z.base64().max(MAX_MAIL_LOGO);
/** Learners without an address that the preview names. */
export const UNREACHABLE_SHOWN = 50;

/** Chosen invoices, or everything the list shows with its filters. Cancelled ones are never sent. */
export const invoiceSelectionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("chosen"),
    invoice_ids: z.array(uuidV7Schema).min(1).max(MAX_EMAIL_INVOICES).transform(ids => [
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
  recipients: z.array(z.object({
    email: z.string(),
    name: z.string(),
    /** Can sign in and open the invoice on the family page. */
    has_access: z.boolean(),
  })),
});
export type InvoiceMailItem = z.infer<typeof invoiceMailItemSchema>;
export const invoiceMailResponseSchema = apiEnvelopeSchema(z.object({
  items: z.array(invoiceMailItemSchema),
  design: invoiceDesignSchema,
  /** Everything that matches, which can be more than `items`. */
  total: z.number().int().nonnegative(),
}));

export const invoiceMailPreviewSchema = z.object({
  /** Invoices that reach at least one guardian. */
  invoices: z.number().int().nonnegative(),
  emails: z.number().int().nonnegative(),
  /** Matching invoices beyond `MAX_EMAIL_INVOICES`. */
  beyond_limit: z.number().int().nonnegative(),
  unreachable: z.number().int().nonnegative(),
  unreachable_learners: z.array(z.string()).max(UNREACHABLE_SHOWN),
});
export type InvoiceMailPreview = z.infer<typeof invoiceMailPreviewSchema>;
export const invoiceMailPreviewResponseSchema = apiEnvelopeSchema(invoiceMailPreviewSchema);

export const emailInvoicesResponseSchema = apiEnvelopeSchema(z.object({
  /** Invoices whose guardians get an email. */
  sent: z.number().int().nonnegative(),
  emails: z.number().int().nonnegative(),
  /** No guardian has an email address. */
  skipped: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
}));
