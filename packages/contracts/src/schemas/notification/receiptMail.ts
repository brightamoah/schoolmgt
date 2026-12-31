import { z } from "zod";
import { invoiceDesignSchema } from "../billing/designs";
import { minorAmountSchema } from "../billing/money";
import { paymentSchema } from "../billing/payments";
import { mailSchoolSchema } from "./invoiceMail";

/** Everything the receipt email and its PDF show. The PDF is drawn when the email is sent. */
export const mailReceiptSchema = z.object({
  school: mailSchoolSchema,
  recipient: z.string().max(200),
  /** A few words of the school above the receipt. */
  note: z.string().max(500).nullable(),
  payment: paymentSchema,
  /** What the learner still owes. */
  owed_minor: minorAmountSchema,
  design: invoiceDesignSchema,
});
export type MailReceipt = z.infer<typeof mailReceiptSchema>;
