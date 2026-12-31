import type { MailReceipt } from "@athena/contracts";
import type { EmailColors } from "./emailColors";
import { amountColors, formatMoney } from "@athena/contracts";
import { escapeHtml, factRow, factTable, greetingHtml, layout, paragraphHtml } from "./emailLayout";
import { formatDate, learnerFacts, PAYMENT_METHODS } from "./invoiceWords";

export function receiptSubject({ payment }: MailReceipt): string {
  // One line only: a line break would end the header.
  return `Receipt ${payment.receipt_number} for ${payment.learner.name}`.replace(/\s+/g, " ");
}

/** The receipt email: a thank you, what was received and what is left. The receipt itself is the attached PDF. */
export function renderReceiptMail(mail: MailReceipt, schoolColors: EmailColors) {
  const { payment, design, school } = mail;
  const money = (minor: number) => formatMoney(minor, payment.currency);
  const colors = amountColors(design, mail.owed_minor);
  const intro = `Thank you. ${school.name} has received a payment for ${payment.learner.name}.`;
  const received = `Received on ${formatDate(payment.received_on)}`;
  const attached = "The receipt is attached as a PDF. Keep it as proof of payment.";
  const footnote = `You receive this because ${school.name} has you as a guardian of ${payment.learner.name}. Contact the school if something is wrong.`;
  const facts: [label: string, value: string][] = [
    ["Learner", payment.learner.name],
    ...learnerFacts(payment.learner),
    ["Receipt number", payment.receipt_number],
    ["Paid by", PAYMENT_METHODS[payment.method]],
    ...(payment.reference
      ? [
          ["Reference", payment.reference] as [string, string],
        ]
      : []),
  ];

  return {
    subject: receiptSubject(mail),
    text: [
      `Hello ${mail.recipient || "there"},`,
      "",
      intro,
      ...(mail.note
        ? ["", mail.note]
        : []),
      "",
      `Amount received: ${money(payment.amount_minor)}`,
      received,
      "",
      ...facts.map(([label, value]) => `${label}: ${value}`),
      `Balance remaining: ${money(mail.owed_minor)}`,
      "",
      attached,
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
        `<p style="font-size:14px;line-height:1.5;color:#57606a;margin:28px 0 0">Amount received</p>
         <p style="font-size:32px;line-height:1.2;font-weight:700;margin:2px 0 4px;color:${colors.paid}">${escapeHtml(money(payment.amount_minor))}</p>
         <p style="font-size:15px;font-weight:700;margin:0 0 20px">${escapeHtml(received)}</p>`,
        factTable([
          ...facts.map(([label, value]) => factRow(label, value)),
          factRow("Balance remaining", money(mail.owed_minor), colors.balance),
        ]),
        paragraphHtml(attached, "20px 0 0"),
      ].join("\n"),
      footnote: escapeHtml(footnote),
      contact: school.contact,
    }, schoolColors),
  };
}
