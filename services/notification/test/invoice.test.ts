import type { MailInvoice } from "@athena/contracts";
import { Buffer } from "node:buffer";
import { DEFAULT_INVOICE_DESIGN, mailInvoiceSchema, queueMailRequestSchema } from "@athena/contracts";
import { describe, expect, it } from "vitest";
import { documentFileName } from "../src/utils/invoiceWords";
import { createMailBuilder, mailSubject, storedMail } from "../src/utils/mailContent";
import { invoicePdf } from "../src/utils/pdf/invoice";
import { readJpeg } from "../src/utils/pdf/jpeg";

const ID = "01a29aed-32c6-7894-b461-0a320fd0265f";

function invoiceMail(change: Partial<MailInvoice["invoice"]> = {}, design: Partial<MailInvoice["design"]> = {}): MailInvoice {
  return mailInvoiceSchema.parse({
    school: {
      name: "Akoma Learning Centre",
      contact: ["12 Ring Road, Accra", "+233 20 000 0000 · office@akoma.localhost"],
    },
    recipient: "Kofi Mensah",
    note: "The office is open until 4 pm.",
    action_url: null,
    design: {
      ...DEFAULT_INVOICE_DESIGN,
      payment_instructions: "Mobile money: 020 000 0000\nReference: the admission number",
      ...design,
    },
    invoice: {
      id: ID,
      institution_id: ID,
      invoice_number: "INV/LAPS/2026/00001",
      title: "Primary 4 Fees – Term 1",
      currency: "GHS",
      issued_on: "2026-12-28",
      due_on: "2027-01-10",
      state: "part_paid",
      total_minor: 130_000,
      paid_minor: 50_000,
      balance_minor: 80_000,
      cancel_reason: null,
      learner: {
        id: ID,
        name: "Akɔsua Ɛsi Mensah",
        admission_number: "LAPS/2025/0001",
        class_name: "Primary 4 A",
      },
      lines: [
        {
          id: ID,
          kind: "charge",
          category: "tuition",
          description: "Tuition",
          amount_minor: 100_000,
        },
        {
          id: ID,
          kind: "charge",
          category: "feeding",
          description: "Feeding <b>",
          amount_minor: 40_000,
        },
        {
          id: ID,
          kind: "discount",
          category: "tuition",
          description: "Sibling discount",
          amount_minor: 10_000,
        },
      ],
      ...change,
    },
  });
}

describe("invoice pdf", () => {
  it.each([
    "classic",
    "banner",
    "centered",
    "modern",
  ] as const)("draws the %s layout on one page", (layout) => {
    const pdf = invoicePdf(invoiceMail({}, { layout, signature_label: "Bursar", footer_note: "Thank you" }), "#2c6c50", null);
    const text = pdf.toString("latin1");
    expect(text.startsWith("%PDF-1.7")).toBe(true);
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(text).toContain("/Count 1>>");
    // Small enough to send to a whole school.
    expect(pdf.length).toBeLessThan(150_000);
  });

  it("points its table of contents at the right places", () => {
    const text = invoicePdf(invoiceMail(), "#2c6c50", null).toString("latin1");
    const table = text.slice(Number(/startxref\n(\d+)/.exec(text)![1]));
    const offsets = [
      ...table.matchAll(/^(\d{10}) 00000 n/gm),
    ].map(match => Number(match[1]));
    expect(offsets.length).toBeGreaterThan(5);
    offsets.forEach((offset, index) => expect(text.slice(offset, offset + 12)).toContain(`${index + 1} 0 obj`));
  });

  it("continues a long invoice on more pages", () => {
    const [line] = invoiceMail().invoice.lines;
    const pdf = invoicePdf(invoiceMail({
      lines: Array.from({ length: 60 }, () => line!),
    }, { paper_size: "a5" }), "#2c6c50", null);
    expect(pdf.toString("latin1")).toMatch(/\/Count [3-9]>>/);
  });

  it("colours paid and owed amounts as the school chose, and nothing is red once it is paid", () => {
    const fills = (mail: MailInvoice) => invoicePdf(mail, "#2c6c50", null).toString("latin1");
    const red = "0.86 0.15 0.15 rg";
    expect(fills(invoiceMail())).toContain(red);
    expect(fills(invoiceMail({}, { balance_color: "#0000ff" }))).toContain("0 0 1 rg");
    expect(fills(invoiceMail({ state: "paid", paid_minor: 130_000, balance_minor: 0 }))).not.toContain(red);
  });

  it("is only given pictures it can print", () => {
    expect(readJpeg(Buffer.from("<svg onload=alert(1)>"))).toBeNull();
    expect(readJpeg(Buffer.from([
      0xFF,
      0xD8,
      0xFF,
      0xE0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
    ]))).toBeNull();
  });
});

describe("invoice email", () => {
  it("says who, how much and when, and attaches the pdf", async () => {
    const mail = invoiceMail();
    const stored = storedMail({ data: {}, invoice: mail }, null);
    const sent = await createMailBuilder(undefined, ID, "brand")("invoice", JSON.parse(JSON.stringify(stored)));

    expect(mailSubject("invoice", stored)).toBe(sent.subject);
    expect(sent.subject).toBe("Invoice INV/LAPS/2026/00001 for Akɔsua Ɛsi Mensah");
    for (const words of [
      "Akoma Learning Centre",
      "Kofi Mensah",
      "Primary 4 A",
      "LAPS/2025/0001",
      "10/01/2027",
      "attached document has the full details, including each fee and how to pay",
    ]) {
      expect(sent.html).toContain(words);
      expect(sent.text).toContain(words);
    }
    expect(sent.html).toContain("#15803d");
    expect(sent.html).toContain("#dc2626");
    // The greeting and the reason come first, and each fee is only in the PDF.
    expect(sent.html).toContain("Hello <strong>Kofi Mensah</strong>,");
    expect(sent.html.indexOf("Hello <strong>")).toBeLessThan(sent.html.indexOf("Outstanding balance"));
    expect(sent.html).toContain("font-family:Arial,Calibri,Tahoma");
    for (const detail of ["Feeding", "Sibling discount", "Mobile money"]) {
      expect(sent.html).not.toContain(detail);
      expect(sent.text).not.toContain(detail);
    }
    expect(sent.attachments).toHaveLength(1);
    expect(sent.attachments![0]!.filename).toBe("INV-LAPS-2026-00001-Akosua-Esi-Mensah.pdf");
    expect(Buffer.from(sent.attachments![0]!.content, "base64").toString("latin1", 0, 5)).toBe("%PDF-");
  });

  it("keeps the file name safe for a mail header", () => {
    const { invoice } = invoiceMail({ invoice_number: "A\"\r\nBcc: x/1" });
    expect(documentFileName(invoice.invoice_number, invoice.learner.name, "invoice")).toMatch(/^[\w.-]+\.pdf$/);
  });

  it("is only queued with its invoice", () => {
    const message = { to: "a@akoma.localhost", template: "invoice" };
    expect(queueMailRequestSchema.safeParse({
      tenant_id: ID,
      messages: [message],
    }).success).toBe(false);
    expect(queueMailRequestSchema.safeParse({
      tenant_id: ID,
      messages: [
        {
          ...message,
          invoice: invoiceMail(),
        },
      ],
    }).success).toBe(true);
    expect(queueMailRequestSchema.safeParse({
      tenant_id: ID,
      messages: [
        {
          ...message,
          template: "notice",
          invoice: invoiceMail(),
        },
      ],
    }).success).toBe(false);
  });
});
