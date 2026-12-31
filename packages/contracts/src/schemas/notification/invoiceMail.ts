import { z } from "zod";
import { invoiceDesignSchema } from "../billing/designs";
import { invoiceDetailSchema } from "../billing/invoices";

export const mailSchoolSchema = z.object({
  name: z.string().min(1).max(200),
  /** Address, then phone, email and website: one line each. */
  contact: z.array(z.string().max(500)).max(4),
});

/** Everything the invoice email and its PDF show. The PDF is drawn when the email is sent. */
export const mailInvoiceSchema = z.object({
  school: mailSchoolSchema,
  recipient: z.string().max(200),
  /** A few words of the school above the invoice. */
  note: z.string().max(500).nullable(),
  /** The invoice on the family page, for guardians who can sign in. */
  action_url: z.url().nullable(),
  invoice: invoiceDetailSchema,
  design: invoiceDesignSchema,
});
export type MailInvoice = z.infer<typeof mailInvoiceSchema>;
