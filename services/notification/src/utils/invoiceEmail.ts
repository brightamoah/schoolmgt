import type { MailInvoice } from "@athena/contracts";
import type { EmailColors } from "./emailColors";
import { amountColors, formatMoney } from "@athena/contracts";
import { escapeHtml, layout } from "./emailLayout";
import { formatDate, learnerFacts, lineAmount } from "./invoiceWords";

const HAIRLINE = "border-top:1px solid #d8dee4";

function row(label: string, value: string, { style = "", strong = false, valueColor }: { style?: string; strong?: boolean; valueColor?: string } = {}): string {
  const valueStyle = [
    strong
      ? "font-weight:600"
      : "",
    style,
    valueColor
      ? `color:${valueColor}`
      : "",
  ].filter(Boolean).join(";");
  return `<tr><td style="padding:9px 16px 9px 0;${style}">${escapeHtml(label)}</td>`
    + `<td align="right" style="padding:9px 0;white-space:nowrap;${valueStyle}">${escapeHtml(value)}</td></tr>`;
}

function table(rows: string[], margin: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:${margin};font-size:15px;line-height:1.5;border-collapse:collapse">${rows.join("")}</table>`;
}

export function invoiceSubject({ invoice }: MailInvoice): string {
  // One line only: a line break would end the header.
  return `Invoice ${invoice.invoice_number} for ${invoice.learner.name}`.replace(/\s+/g, " ");
}

/**
 * The invoice email, most important first: whose invoice it is, what is owed and when, then the details. The
 * PDF is attached, so nobody needs an account.
 */
export function renderInvoiceMail(mail: MailInvoice, schoolColors: EmailColors) {
  const { invoice, design, school } = mail;
  const money = (minor: number) => formatMoney(minor, invoice.currency);
  const colors = amountColors(design, invoice.balance_minor);
  const isPaid = invoice.balance_minor === 0;
  const due = formatDate(invoice.due_on);
  const facts = learnerFacts(invoice);
  const status = isPaid
    ? "Fully paid. Thank you."
    : invoice.state === "overdue"
      ? `Was due on ${due}`
      : `Due by ${due}`;
  const greeting = `Hello ${mail.recipient || "there"},`;
  const intro = `Here is the invoice for ${invoice.title} from ${school.name}. It is attached as a PDF, which you can keep or print.`;
  const footnote = `You receive this because ${school.name} has you as a guardian of ${invoice.learner.name}. Contact the school if something is wrong.`;

  const lines = invoice.lines.map(line => row(line.description, lineAmount(invoice, line), { style: HAIRLINE }));
  const totals = [
    row("Total", money(invoice.total_minor), { style: "border-top:2px solid #1f2328;font-weight:600" }),
    row("Paid", money(invoice.paid_minor), { style: "font-weight:600", valueColor: colors.paid }),
    row("Outstanding balance", money(invoice.balance_minor), { style: "font-weight:700;font-size:17px", valueColor: colors.balance }),
  ];
  const paragraph = (text: string, margin: string) =>
    `<p style="margin:${margin};white-space:pre-line">${escapeHtml(text)}</p>`;
  const title = (text: string) => `<h2 style="font-size:16px;line-height:1.4;font-weight:700;margin:28px 0 8px">${escapeHtml(text)}</h2>`;

  return {
    subject: invoiceSubject(mail),
    text: [
      greeting,
      "",
      intro,
      ...(mail.note
        ? ["", mail.note]
        : []),
      "",
      `Learner: ${invoice.learner.name}`,
      ...facts.map(([label, value]) => `${label}: ${value}`),
      `Invoice number: ${invoice.invoice_number}`,
      `Issued: ${formatDate(invoice.issued_on)}`,
      `Due: ${due}`,
      "",
      ...invoice.lines.map(line => `${line.description}: ${lineAmount(invoice, line)}`),
      "",
      `Total: ${money(invoice.total_minor)}`,
      `Paid: ${money(invoice.paid_minor)}`,
      `Outstanding balance: ${money(invoice.balance_minor)}`,
      ...(design.payment_instructions && !isPaid
        ? ["", "How to pay", design.payment_instructions]
        : []),
      ...(mail.action_url
        ? ["", `Open the invoice: ${mail.action_url}`]
        : []),
      "",
      footnote,
      ...school.contact,
    ].join("\n"),
    html: layout({
      tenantName: school.name,
      heading: invoice.learner.name,
      subheading: facts.map(([label, value]) => `${escapeHtml(label)} <strong style="color:#1f2328">${escapeHtml(value)}</strong>`).join(" &nbsp;·&nbsp; "),
      body: [
        `<p style="font-size:14px;line-height:1.5;color:#57606a;margin:0">Outstanding balance</p>
         <p style="font-size:34px;line-height:1.2;font-weight:700;margin:2px 0 4px;color:${colors.balance}">${escapeHtml(money(invoice.balance_minor))}</p>
         <p style="font-size:15px;font-weight:600;margin:0 0 24px">${escapeHtml(status)}</p>`,
        paragraph(greeting, "0 0 12px"),
        paragraph(intro, "0"),
        mail.note
          ? paragraph(mail.note, "12px 0 0")
          : "",
        title(invoice.title),
        table([
          ...lines,
          ...totals,
        ], "0"),
        design.payment_instructions && !isPaid
          ? title("How to pay") + paragraph(design.payment_instructions, "0")
          : "",
        title("Invoice details"),
        table([
          row("Invoice number", invoice.invoice_number, { style: HAIRLINE, strong: true }),
          row("Issued", formatDate(invoice.issued_on), { style: HAIRLINE, strong: true }),
          row("Due", due, { style: HAIRLINE, strong: true }),
        ], "0"),
      ].join("\n"),
      ...(mail.action_url
        ? { actionLabel: "Open the invoice", actionUrl: mail.action_url }
        : {}),
      footnote: escapeHtml(footnote),
      contact: school.contact,
    }, schoolColors),
  };
}
