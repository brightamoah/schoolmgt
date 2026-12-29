import type { MailInvoice } from "@athena/contracts";
import type { EmailColors } from "./emailColors";
import { amountColors, formatMoney } from "@athena/contracts";
import { escapeHtml, FONT, greetingHtml, layout } from "./emailLayout";
import { formatDate, learnerFacts } from "./invoiceWords";

const CELL = "border-top:1px solid #d8dee4;padding:9px 0";

function row(label: string, value: string, color = "#1f2328"): string {
  return `<tr><td style="${CELL};color:#57606a">${escapeHtml(label)}</td>`
    + `<td align="right" style="${CELL} 9px 16px;font-weight:700;color:${color}">${escapeHtml(value)}</td></tr>`;
}

function table(rows: string[]): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="${FONT};font-size:15px;line-height:1.5;border-collapse:collapse">${rows.join("")}</table>`;
}

export function invoiceSubject({ invoice }: MailInvoice): string {
  // One line only: a line break would end the header.
  return `Invoice ${invoice.invoice_number} for ${invoice.learner.name}`.replace(/\s+/g, " ");
}

/**
 * The invoice email: who it is for and why it was sent, then a short summary. Everything else, such as each
 * fee and how to pay, is in the attached PDF, so nobody needs an account.
 */
export function renderInvoiceMail(mail: MailInvoice, schoolColors: EmailColors) {
  const { invoice, design, school } = mail;
  const money = (minor: number) => formatMoney(minor, invoice.currency);
  const colors = amountColors(design, invoice.balance_minor);
  const isPaid = invoice.balance_minor === 0;
  const due = formatDate(invoice.due_on);
  const status = isPaid
    ? "Fully paid. Thank you."
    : invoice.state === "overdue"
      ? `Was due on ${due}`
      : `Due by ${due}`;
  const intro = `This is the invoice for ${invoice.title} for ${invoice.learner.name} from ${school.name}.`;
  const attached = design.payment_instructions && !isPaid
    ? "The attached document has the full details, including each fee and how to pay. You can keep or print it."
    : "The attached document has the full details, including each fee. You can keep or print it.";
  const footnote = `You receive this because ${school.name} has you as a guardian of ${invoice.learner.name}. Contact the school if something is wrong.`;
  const facts: [label: string, value: string][] = [
    ["Learner", invoice.learner.name],
    ...learnerFacts(invoice),
    ["Invoice number", invoice.invoice_number],
  ];
  const paragraph = (text: string, margin: string) =>
    `<p style="margin:${margin};white-space:pre-line">${escapeHtml(text)}</p>`;

  return {
    subject: invoiceSubject(mail),
    text: [
      `Hello ${mail.recipient || "there"},`,
      "",
      intro,
      ...(mail.note
        ? ["", mail.note]
        : []),
      "",
      `Outstanding balance: ${money(invoice.balance_minor)}`,
      status,
      "",
      ...facts.map(([label, value]) => `${label}: ${value}`),
      `Total: ${money(invoice.total_minor)}`,
      `Paid: ${money(invoice.paid_minor)}`,
      "",
      attached,
      ...(mail.action_url
        ? ["", `Open the invoice: ${mail.action_url}`]
        : []),
      "",
      footnote,
      ...school.contact,
    ].join("\n"),
    html: layout({
      tenantName: school.name,
      body: [
        greetingHtml(mail.recipient),
        paragraph(intro, "0"),
        mail.note
          ? paragraph(mail.note, "12px 0 0")
          : "",
        `<p style="font-size:14px;line-height:1.5;color:#57606a;margin:28px 0 0">Outstanding balance</p>
         <p style="font-size:32px;line-height:1.2;font-weight:700;margin:2px 0 4px;color:${colors.balance}">${escapeHtml(money(invoice.balance_minor))}</p>
         <p style="font-size:15px;font-weight:700;margin:0 0 20px">${escapeHtml(status)}</p>`,
        table([
          ...facts.map(([label, value]) => row(label, value)),
          row("Total", money(invoice.total_minor)),
          row("Paid", money(invoice.paid_minor), colors.paid),
        ]),
        paragraph(attached, "20px 0 0"),
      ].join("\n"),
      ...(mail.action_url
        ? { actionLabel: "Open the invoice", actionUrl: mail.action_url }
        : {}),
      footnote: escapeHtml(footnote),
      contact: school.contact,
    }, schoolColors),
  };
}
