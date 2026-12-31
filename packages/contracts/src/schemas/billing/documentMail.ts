import { z } from "zod";
import { apiEnvelopeSchema } from "../common";

/** What emailing invoices and emailing receipts have in common. */

/** Documents emailed in one go; a larger school sends in parts. */
export const MAX_EMAIL_DOCUMENTS = 500;
/** The logo as a small JPEG in base64, about 90 KB of image. */
export const MAX_MAIL_LOGO = 120_000;
export const mailLogoSchema = z.base64().max(MAX_MAIL_LOGO);
/** Learners without an address that the preview names. */
export const UNREACHABLE_SHOWN = 50;

export const mailRecipientSchema = z.object({
  email: z.string(),
  name: z.string(),
  /** Can sign in to the family page. */
  has_access: z.boolean(),
});
export type MailRecipient = z.infer<typeof mailRecipientSchema>;

export const documentMailPreviewSchema = z.object({
  /** Documents that reach at least one guardian. */
  documents: z.number().int().nonnegative(),
  emails: z.number().int().nonnegative(),
  /** Matching documents beyond `MAX_EMAIL_DOCUMENTS`. */
  beyond_limit: z.number().int().nonnegative(),
  unreachable: z.number().int().nonnegative(),
  unreachable_learners: z.array(z.string()).max(UNREACHABLE_SHOWN),
});
export type DocumentMailPreview = z.infer<typeof documentMailPreviewSchema>;
export const documentMailPreviewResponseSchema = apiEnvelopeSchema(documentMailPreviewSchema);

export const documentMailResultSchema = z.object({
  /** Documents whose guardians get an email. */
  sent: z.number().int().nonnegative(),
  emails: z.number().int().nonnegative(),
  /** No guardian has an email address. */
  skipped: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
});
export type DocumentMailResult = z.infer<typeof documentMailResultSchema>;
export const documentMailResultResponseSchema = apiEnvelopeSchema(documentMailResultSchema);
