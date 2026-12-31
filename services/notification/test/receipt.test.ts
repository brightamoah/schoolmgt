import type { MailReceipt } from "@athena/contracts";
import { Buffer } from "node:buffer";
import { DEFAULT_INVOICE_DESIGN, mailReceiptSchema, queueMailRequestSchema, receiptPaperSizeSchema } from "@athena/contracts";
import { describe, expect, it } from "vitest";
import { createMailBuilder, mailSubject, storedMail } from "../src/utils/mailContent";
import { receiptPdf } from "../src/utils/pdf/receipt";

const ID = "01a29aed-32c6-7894-b461-0a320fd0265f";

function receiptMail(change: Partial<MailReceipt["payment"]> = {}, design: Partial<MailReceipt["design"]> = {}, owed = 80_000): MailReceipt {
  return mailReceiptSchema.parse({
    school: {
      name: "Akoma Learning Centre",
      contact: ["12 Ring Road, Accra", "+233 20 000 0000 · office@akoma.localhost"],
    },
    recipient: "Kofi Mensah",
    note: "The office is open until 4 pm.",
    owed_minor: owed,
    design: {
      ...DEFAULT_INVOICE_DESIGN,
      signature_label: "Accounts office",
      ...design,
    },
    payment: {
      id: ID,
      institution_id: ID,
      receipt_number: "RCT/LAPS/2026/00007",
      currency: "GHS",
      amount_minor: 150_000,
      method: "mobile_money",
      reference: "MP2612.0911.A1",
      paid_by: "Kwame Mensah",
      note: null,
      received_on: "2026-12-29",
      status: "recorded",
      reversal_reason: null,
      allocations: [
        {
          invoice_number: "INV/LAPS/2026/00001",
          title: "Primary 4 Fees – Term 1",
          amount_minor: 120_000,
        },
      ],
      learner: {
        id: ID,
        name: "Akɔsua Ɛsi Mensah",
        admission_number: "LAPS/2025/0001",
        class_name: "Primary 4 A",
      },
      ...change,
    },
  });
}
const draw = (mail: MailReceipt) => receiptPdf(mail, "#2c6c50", null).toString("latin1");
const pageSize = (text: string) => /\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(text)!.slice(1).map(Number);

describe("receipt pdf", () => {
  it.each(receiptPaperSizeSchema.options.flatMap(paper => (["classic", "modern"] as const).map(layout => ({ paper, layout }))))(
    "fits $layout on one page of $paper",
    ({ paper, layout }) => {
      const text = draw(receiptMail({}, { layout, receipt_paper_size: paper }));
      expect(text.startsWith("%PDF-1.7")).toBe(true);
      expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
      expect(text).toContain("/Count 1>>");
      expect(text.length).toBeLessThan(150_000);
    },
  );

  it("uses the paper of the settings, and a roll is only as long as the receipt", () => {
    expect(pageSize(draw(receiptMail({}, { receipt_paper_size: "a4" })))).toEqual([595.28, 841.89]);
    const [width, short] = pageSize(draw(receiptMail({}, { receipt_paper_size: "thermal_80" })));
    expect(width).toBe(226.77);
    expect(short).toBeLessThan(700);
    const [item] = receiptMail().payment.allocations;
    const [, long] = pageSize(draw(receiptMail({
      allocations: [item!, item!, item!, item!],
    }, { receipt_paper_size: "thermal_80" })));
    expect(long).toBeGreaterThan(short!);
  });

  it("continues on another page when it is long", () => {
    const [item] = receiptMail().payment.allocations;
    const allocations = Array.from({ length: 30 }, () => ({ ...item!, amount_minor: 5000 }));
    for (const layout of ["classic", "modern"] as const) {
      expect(draw(receiptMail({ allocations }, { layout }))).toMatch(/\/Count [2-9]>>/);
    }
  });

  it("uses the colours of the settings", () => {
    const red = "0.86 0.15 0.15 rg";
    expect(draw(receiptMail())).toContain(red);
    expect(draw(receiptMail({}, {}, 0))).not.toContain(red);
    const own = draw(receiptMail({}, { accent_color: "#0000ff", paid_color: "#ff0000", balance_color: "#00ff00" }));
    for (const fill of ["0 0 1 rg", "1 0 0 rg", "0 1 0 rg"]) expect(own).toContain(fill);
  });
});

describe("receipt email", () => {
  it("says what was received and what is left, and attaches the pdf", async () => {
    const stored = storedMail({
      data: {},
      receipt: receiptMail(),
    }, null);
    const sent = await createMailBuilder(undefined, ID, "brand")("receipt", JSON.parse(JSON.stringify(stored)));

    expect(mailSubject("receipt", stored)).toBe(sent.subject);
    expect(sent.subject).toBe("Receipt RCT/LAPS/2026/00007 for Akɔsua Ɛsi Mensah");
    for (const words of [
      "Akoma Learning Centre has received a payment for Akɔsua Ɛsi Mensah",
      "1,500.00",
      "800.00",
      "29/12/2026",
      "Mobile money",
      "MP2612.0911.A1",
      "Primary 4 A",
      "The office is open until 4 pm.",
    ]) {
      expect(sent.html).toContain(words);
      expect(sent.text).toContain(words);
    }
    expect(sent.html).toContain("Hello <strong>Kofi Mensah</strong>,");
    expect(sent.attachments).toHaveLength(1);
    expect(sent.attachments![0]!.filename).toBe("RCT-LAPS-2026-00007-Akosua-Esi-Mensah.pdf");
    expect(Buffer.from(sent.attachments![0]!.content, "base64").toString("latin1", 0, 5)).toBe("%PDF-");
  });

  it("is only queued with its receipt", () => {
    const accepts = (message: object) => queueMailRequestSchema.safeParse({
      tenant_id: ID,
      messages: [
        { to: "a@akoma.localhost", ...message },
      ],
    }).success;
    expect(accepts({ template: "receipt" })).toBe(false);
    expect(accepts({
      template: "receipt",
      receipt: receiptMail(),
    })).toBe(true);
    expect(accepts({
      template: "notice",
      receipt: receiptMail(),
    })).toBe(false);
  });
});
