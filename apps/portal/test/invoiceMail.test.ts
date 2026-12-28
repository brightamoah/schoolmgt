import type { InvoiceDetail } from "@athena/contracts";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { formatDay } from "../shared/utils/dates";

function line(description: string, amount_minor: number, kind = "charge") {
  return {
    id: description,
    description,
    amount_minor,
    kind,
    category: "tuition",
  };
}
const invoice = {
  id: "i1",
  invoice_number: "INV-7",
  title: "First term fees",
  currency: "GHS",
  issued_on: "2026-12-01",
  due_on: "2027-01-10",
  state: "part_paid",
  total_minor: 9000,
  paid_minor: 4000,
  balance_minor: 5000,
  learner: {
    id: "l1",
    name: "Kofi Mensah",
    admission_number: "A-1",
    class_name: "Basic 4 Gold",
  },
  lines: [
    line("Tuition", 10000),
    line("Sibling discount", 1000, "discount"),
  ],
} as unknown as InvoiceDetail;
const school = { schoolName: "Akoma Learning Centre", note: null };
const guardian = { email: "ama@akoma.localhost", name: "Ama Mensah", has_access: false };

let invoiceNotice: typeof import("../server/utils/invoiceMail").invoiceNotice;
beforeAll(async () => {
  vi.stubGlobal("formatDay", formatDay);
  ({ invoiceNotice } = await import("../server/utils/invoiceMail"));
});

describe("an invoice by email", () => {
  it("holds the whole invoice, with discounts taken off", () => {
    const notice = invoiceNotice(invoice, guardian, school);
    expect(notice.message).toContain("by 10/01/2027");
    expect(notice.rows).toContainEqual([
      "Tuition",
      expect.stringContaining("100.00"),
    ]);
    expect(notice.rows).toContainEqual([
      "Sibling discount",
      expect.stringMatching(/^-.*10\.00/),
    ]);
    expect(notice.totals!.at(-1)![1]).toContain("50.00");
  });

  it("has a button only for guardians who can sign in", () => {
    expect(invoiceNotice(invoice, guardian, school).path).toBeUndefined();
    expect(invoiceNotice(invoice, { ...guardian, has_access: true }, school).path).toContain("invoice=i1");
  });

  it("adds the last lines of a long invoice together", () => {
    const long = {
      ...invoice,
      lines: Array.from({ length: 20 }, (_, index) => line(`Item ${index}`, 100)),
    };
    const { rows } = invoiceNotice(long, guardian, school);
    expect(rows!.at(-1)).toEqual([
      "Other charges",
      expect.stringContaining("8.00"),
    ]);
  });
});
