import type { MailInvoice, MailTemplate, ThemePrimaryColor } from "@athena/contracts";
import type { R2Bucket } from "@cloudflare/workers-types";
import type { OutgoingMail } from "./mailer";
import type { Jpeg } from "./pdf/jpeg";
import { mailInvoiceSchema, mailTemplateDataSchema } from "@athena/contracts";
import { z } from "zod";
import { emailColors } from "./emailColors";
import { invoiceSubject, renderInvoiceMail } from "./invoiceEmail";
import { invoiceFileName } from "./invoiceWords";
import { loadMailLogo } from "./mailLogo";
import { invoicePdf } from "./pdf/invoice";
import { renderMail } from "./templates";

const storedInvoiceSchema = z.object({
  invoice: mailInvoiceSchema,
  logo_key: z.string().nullable(),
});

/** What is kept of an email until it is sent. The PDF is drawn then, so the queue and the database stay small. */
export function storedMail(
  message: { data: Record<string, string>; invoice?: MailInvoice | undefined },
  logoKey: string | null,
) {
  return message.invoice
    ? { invoice: message.invoice, logo_key: logoKey }
    : message.data;
}

export function mailSubject(template: MailTemplate, stored: unknown): string {
  return template === "invoice"
    ? invoiceSubject(storedInvoiceSchema.parse(stored).invoice)
    : renderMail(template, mailTemplateDataSchema.parse(stored), "brand").subject;
}

/** Turns stored emails into finished ones. The logo is read once for all emails of a delivery. */
export function createMailBuilder(files: R2Bucket | undefined, tenantId: string, color: ThemePrimaryColor) {
  const logos = new Map<string, Promise<Jpeg | null>>();
  function logo(key: string): Promise<Jpeg | null> {
    let picture = logos.get(key);
    if (!picture) logos.set(key, picture = loadMailLogo(files, tenantId, key));
    return picture;
  }

  return async (template: MailTemplate, stored: unknown): Promise<Omit<OutgoingMail, "to">> => {
    if (template !== "invoice") return renderMail(template, mailTemplateDataSchema.parse(stored), color);

    const { invoice, logo_key: logoKey } = storedInvoiceSchema.parse(stored);
    const colors = emailColors[color];
    const pdf = invoicePdf(invoice, colors.button, logoKey
      ? await logo(logoKey)
      : null);
    return {
      ...renderInvoiceMail(invoice, colors),
      attachments: [
        {
          filename: invoiceFileName(invoice.invoice),
          content: pdf.toString("base64"),
          mimeType: "application/pdf",
        },
      ],
    };
  };
}
