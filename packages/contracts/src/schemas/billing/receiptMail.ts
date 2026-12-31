import { z } from "zod";
import { apiEnvelopeSchema, isoDateSchema, optionalTextSchema, tenantScopeSchema, uuidV7Schema } from "../common";
import { invoiceDesignSchema } from "./designs";
import { mailLogoSchema, mailRecipientSchema, MAX_EMAIL_DOCUMENTS } from "./documentMail";
import { minorAmountSchema } from "./money";
import { paymentMethodSchema, paymentSchema } from "./payments";

/** Chosen payments, or everything the list shows with its filters. Reversed ones are never sent. */
export const receiptSelectionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("chosen"),
    payment_ids: z.array(uuidV7Schema).min(1).max(MAX_EMAIL_DOCUMENTS).transform(ids => [
      ...new Set(ids),
    ]),
  }),
  z.object({
    kind: z.literal("matching"),
    method: paymentMethodSchema.optional(),
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
    search: z.string().trim().max(120).optional(),
  }),
]);
export type ReceiptSelection = z.input<typeof receiptSelectionSchema>;

export const previewReceiptMailRequestSchema = z.object({
  institution_id: uuidV7Schema,
  selection: receiptSelectionSchema,
});
export const emailReceiptsRequestSchema = previewReceiptMailRequestSchema.extend({
  /** A few words of the school above the receipt. */
  note: optionalTextSchema(500),
  /** For the PDF. The browser prepares it, because servers cannot convert every image format. */
  logo: mailLogoSchema.nullish().transform(value => value ?? null),
});

/** Academic: the payments with everyone who should get the receipt. */
export const receiptMailWithTenantRequestSchema = previewReceiptMailRequestSchema.extend(tenantScopeSchema.shape);
export const receiptMailItemSchema = z.object({
  payment: paymentSchema,
  /** What the learner still owes now, in the currency of the payment. */
  owed_minor: minorAmountSchema,
  recipients: z.array(mailRecipientSchema),
});
export type ReceiptMailItem = z.infer<typeof receiptMailItemSchema>;
export const receiptMailResponseSchema = apiEnvelopeSchema(z.object({
  items: z.array(receiptMailItemSchema),
  design: invoiceDesignSchema,
  /** Everything that matches, which can be more than `items`. */
  total: z.number().int().nonnegative(),
}));
