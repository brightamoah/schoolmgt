import type { InvoiceDetail, PaymentMethod } from "@athena/contracts";
import { formatMoney } from "@athena/contracts";

/** Emails and their PDFs are in English; dates are day first, as everywhere in Athena. */
export function formatDate(isoDate: string): string {
  return isoDate.split("-").reverse().join("/");
}

/** As `fees.methods` in the portal. */
export const PAYMENT_METHODS: Record<PaymentMethod, string> = {
  cash: "Cash",
  mobile_money: "Mobile money",
  bank_transfer: "Bank transfer",
  bank_deposit: "Bank deposit",
  card: "Card",
  cheque: "Cheque",
  other: "Other",
};

/** The class and admission number of the learner a document is for. */
export function learnerFacts(learner: InvoiceDetail["learner"]): [label: string, value: string][] {
  return [
    ...(learner.class_name
      ? [
          ["Class", learner.class_name] as [string, string],
        ]
      : []),
    ["Admission no.", learner.admission_number],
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
export function documentFileName(number: string, learner: string, fallback: string): string {
  const name = `${number} ${learner}`
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[ɔɛŋ]/gi, letter => PLAIN[letter] ?? "")
    .replace(/[^\w.-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-|-$/g, "");
  return `${name || fallback}.pdf`;
}
