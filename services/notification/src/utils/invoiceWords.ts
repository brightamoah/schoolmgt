import type { InvoiceDetail } from "@athena/contracts";
import { formatMoney } from "@athena/contracts";

/** Emails and their PDFs are in English; dates are day first, as everywhere in Athena. */
export function formatDate(isoDate: string): string {
  return isoDate.split("-").reverse().join("/");
}

/** `Ama Mensah` with her class and admission number: who the invoice is for. */
export function learnerFacts(invoice: InvoiceDetail): [label: string, value: string][] {
  return [
    ...(invoice.learner.class_name
      ? [
          ["Class", invoice.learner.class_name] as [string, string],
        ]
      : []),
    ["Admission no.", invoice.learner.admission_number],
  ];
}

export function lineAmount(invoice: InvoiceDetail, line: InvoiceDetail["lines"][number]): string {
  return formatMoney(line.kind === "discount"
    ? -line.amount_minor
    : line.amount_minor, invoice.currency);
}

/** Letters of Ghanaian names that have no plain letter inside them. */
const PLAIN: Record<string, string> = {
  ɔ: "o",
  Ɔ: "O",
  ɛ: "e",
  Ɛ: "E",
  ŋ: "n",
  Ŋ: "N",
};

/** The name of the attached file. It is written into a mail header, so only plain letters are left. */
export function invoiceFileName(invoice: InvoiceDetail): string {
  const name = `${invoice.invoice_number} ${invoice.learner.name}`
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[ɔɛŋ]/gi, letter => PLAIN[letter] ?? "")
    .replace(/[^\w.-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-|-$/g, "");
  return `${name || "invoice"}.pdf`;
}
