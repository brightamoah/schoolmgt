import type { InvoiceDetail, InvoiceMailItem, previewInvoiceMailRequestSchema } from "@athena/contracts";
import type { RequestEvent } from "nuxt/server";
import type { z } from "zod";
import type { Notice } from "./notices";
import { formatMoney, invoiceMailResponseSchema } from "@athena/contracts";

/** The invoices to send, with the guardians who should get them. */
export async function loadInvoiceMail(
  event: RequestEvent,
  tenantId: string,
  today: string,
  input: z.infer<typeof previewInvoiceMailRequestSchema>,
) {
  const { data } = await billingRequest(
    event,
    tenantId,
    {
      method: "POST",
      path: "invoices/mail",
      body: { institution_id: input.institution_id, selection: input.selection, today },
    },
    payload => invoiceMailResponseSchema.parse(payload),
  );
  return data;
}

/** Lines the email lists; the rest is added together, so a long invoice stays readable. */
const MAX_LINES = 12;

/** The whole invoice in the email itself: many guardians have no account to look it up with. */
export function invoiceNotice(
  invoice: InvoiceDetail,
  recipient: InvoiceMailItem["recipients"][number],
  { schoolName, note }: { schoolName: string; note: string | null },
): Notice {
  const money = (minor: number) => formatMoney(minor, invoice.currency);
  const signed = (line: InvoiceDetail["lines"][number]) => line.kind === "discount"
    ? -line.amount_minor
    : line.amount_minor;
  const fits = invoice.lines.length <= MAX_LINES + 1;
  const listed = fits
    ? invoice.lines
    : invoice.lines.slice(0, MAX_LINES);
  const rest = invoice.lines.slice(listed.length).reduce((sum, line) => sum + signed(line), 0);
  const isPaid = invoice.balance_minor === 0;
  const due = formatDay(invoice.due_on, "en");

  return {
    to: recipient.email,
    name: recipient.name,
    subject: `Invoice ${invoice.invoice_number} for ${invoice.learner.name}`,
    heading: invoice.title,
    message: [
      `Here is the invoice for ${invoice.learner.name}${invoice.learner.class_name
        ? ` (${invoice.learner.class_name})`
        : ""} from ${schoolName}.`,
      isPaid
        ? "It is fully paid. Thank you."
        : invoice.state === "overdue"
          ? `${money(invoice.balance_minor)} was due on ${due}.`
          : `Please pay ${money(invoice.balance_minor)} by ${due}.`,
      ...(note
        ? [note]
        : []),
    ].join("\n\n"),
    rows: [
      ["Invoice number", invoice.invoice_number],
      ["Admission number", invoice.learner.admission_number],
      [
        "Issued",
        formatDay(invoice.issued_on, "en"),
      ],
      ["Due", due],
      ...listed.map((line): [string, string] => [
        line.description,
        money(signed(line)),
      ]),
      ...(fits
        ? []
        : [
            [
              "Other charges",
              money(rest),
            ] as [string, string],
          ]),
    ],
    totals: [
      [
        "Total",
        money(invoice.total_minor),
      ],
      [
        "Paid",
        money(invoice.paid_minor),
      ],
      [
        "To pay",
        money(invoice.balance_minor),
      ],
    ],
    // Without an account the button would only lead to a sign-in page.
    ...(recipient.has_access
      ? {
          actionLabel: "Open the invoice",
          path: `/invoices?learner=${invoice.learner.id}&invoice=${invoice.id}&view=family`,
        }
      : {}),
    footnote: `You receive this because ${schoolName} has you as a guardian of ${invoice.learner.name}. Contact the school if something is wrong.`,
  };
}
