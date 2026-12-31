import type { MailInvoice, MailReceipt, MailTemplate, ThemePrimaryColor } from "@athena/contracts";
import type { R2Bucket } from "@cloudflare/workers-types";
import type { Buffer } from "node:buffer";
import type { OutgoingMail } from "./mailer";
import type { Jpeg } from "./pdf/jpeg";
import { mailInvoiceSchema, mailReceiptSchema, mailTemplateDataSchema } from "@athena/contracts";
import { z } from "zod";
import { emailColors } from "./emailColors";
import { invoiceSubject, renderInvoiceMail } from "./invoiceEmail";
import { documentFileName } from "./invoiceWords";
import { loadMailLogo } from "./mailLogo";
import { invoicePdf } from "./pdf/invoice";
import { receiptPdf } from "./pdf/receipt";
import { receiptSubject, renderReceiptMail } from "./receiptEmail";
import { renderMail } from "./templates";

const storedInvoiceSchema = z.object({
  invoice: mailInvoiceSchema,
  logo_key: z.string().nullable(),
});

const storedReceiptSchema = z.object({
  receipt: mailReceiptSchema,
  logo_key: z.string().nullable(),
});

/** What is kept of an email until it is sent. The PDF is drawn then, so the queue and the database stay small. */
export function storedMail(
  message: { data: Record<string, string>; invoice?: MailInvoice | undefined; receipt?: MailReceipt | undefined },
  logoKey: string | null,
) {
  if (message.invoice) return { invoice: message.invoice, logo_key: logoKey };
  if (message.receipt) return { receipt: message.receipt, logo_key: logoKey };
  return message.data;
}

export function mailSubject(template: MailTemplate, stored: unknown): string {
  if (template === "invoice") return invoiceSubject(storedInvoiceSchema.parse(stored).invoice);
  if (template === "receipt") return receiptSubject(storedReceiptSchema.parse(stored).receipt);
  return renderMail(template, mailTemplateDataSchema.parse(stored), "brand").subject;
}

/** Turns stored emails into finished ones. The logo is read once for all emails of a delivery. */
export function createMailBuilder(files: R2Bucket | undefined, tenantId: string, color: ThemePrimaryColor) {
  const logos = new Map<string, Promise<Jpeg | null>>();
  async function logo(key: string | null): Promise<Jpeg | null> {
    if (!key) return null;
    let picture = logos.get(key);
    if (!picture) logos.set(key, picture = loadMailLogo(files, tenantId, key));
    return picture;
  }
  const colors = emailColors[color];

  return async (template: MailTemplate, stored: unknown): Promise<Omit<OutgoingMail, "to">> => {
    if (template === "invoice") {
      const { invoice: mail, logo_key: logoKey } = storedInvoiceSchema.parse(stored);
      const { invoice } = mail;
      return {
        ...renderInvoiceMail(mail, colors),
        attachments: [
          attachment(
            documentFileName(invoice.invoice_number, invoice.learner.name, "invoice"),
            invoicePdf(mail, colors.button, await logo(logoKey)),
          ),
        ],
      };
    }
    if (template === "receipt") {
      const { receipt: mail, logo_key: logoKey } = storedReceiptSchema.parse(stored);
      const { payment } = mail;
      return {
        ...renderReceiptMail(mail, colors),
        attachments: [
          attachment(
            documentFileName(payment.receipt_number, payment.learner.name, "receipt"),
            receiptPdf(mail, colors.button, await logo(logoKey)),
          ),
        ],
      };
    }
    return renderMail(template, mailTemplateDataSchema.parse(stored), color);
  };
}

function attachment(filename: string, pdf: Buffer) {
  return {
    filename,
    content: pdf.toString("base64"),
    mimeType: "application/pdf",
  };
}
