import type { MailInvoice } from "@athena/contracts";
import type { EmailColors } from "./emailColors";
import { amountColors, formatMoney } from "@athena/contracts";
import { escapeHtml, factRow, factTable, greetingHtml, layout, paragraphHtml } from "./emailLayout";
import { formatDate, learnerFacts } from "./invoiceWords";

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
    ...learnerFacts(invoice.learner),
    ["Invoice number", invoice.invoice_number],
  ];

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
        paragraphHtml(intro, "0"),
        mail.note
          ? paragraphHtml(mail.note, "12px 0 0")
          : "",
        `<p style="font-size:14px;line-height:1.5;color:#57606a;margin:28px 0 0">Outstanding balance</p>
         <p style="font-size:32px;line-height:1.2;font-weight:700;margin:2px 0 4px;color:${colors.balance}">${escapeHtml(money(invoice.balance_minor))}</p>
         <p style="font-size:15px;font-weight:700;margin:0 0 20px">${escapeHtml(status)}</p>`,
        factTable([
          ...facts.map(([label, value]) => factRow(label, value)),
          factRow("Total", money(invoice.total_minor)),
          factRow("Paid", money(invoice.paid_minor), colors.paid),
        ]),
        paragraphHtml(attached, "20px 0 0"),
      ].join("\n"),
      ...(mail.action_url
        ? { actionLabel: "Open the invoice", actionUrl: mail.action_url }
        : {}),
      footnote: escapeHtml(footnote),
      contact: school.contact,
    }, schoolColors),
  };
}
