import type { Institution, InvoiceMailItem } from "@athena/contracts";
import { DEFAULT_INVOICE_DESIGN } from "@athena/contracts";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { schoolContactLines } from "../shared/utils/schoolContact";

const item = {
  invoice: {
    id: "i1",
    invoice_number: "INV-7",
    cancel_reason: "Typed by staff",
    learner: {
      id: "l1",
      name: "Kofi Mensah",
      admission_number: "A-1",
      class_name: "Basic 4 Gold",
    },
  },
} as unknown as InvoiceMailItem;
const institution = {
  name: "Akoma Learning Centre",
  address_line1: "12 Ring Road",
  address_line2: null,
  city: "Accra",
  region: null,
  phone: "+233 20 000 0000",
  email: "office@akoma.localhost",
  website: null,
} as unknown as Institution;
const guardian = { email: "ama@akoma.localhost", name: "Ama Mensah", has_access: false };
const options = {
  institution,
  design: DEFAULT_INVOICE_DESIGN,
  note: null,
  appUrl: "http://akoma.localhost:3000",
};

let invoiceMessage: typeof import("../server/utils/invoiceMail").invoiceMessage;
beforeAll(async () => {
  vi.stubGlobal("schoolContactLines", schoolContactLines);
  ({ invoiceMessage } = await import("../server/utils/invoiceMail"));
});

describe("an invoice by email", () => {
  it("names the school and the guardian", () => {
    const message = invoiceMessage(item, guardian, options);
    expect(message.to).toBe(guardian.email);
    expect(message.invoice!.recipient).toBe("Ama Mensah");
    expect(message.invoice!.school).toEqual({
      name: "Akoma Learning Centre",
      contact: ["12 Ring Road, Accra", "+233 20 000 0000 · office@akoma.localhost"],
    });
  });

  it("has a button only for guardians who can sign in", () => {
    expect(invoiceMessage(item, guardian, options).invoice!.action_url).toBeNull();
    expect(invoiceMessage(item, { ...guardian, has_access: true }, options).invoice!.action_url)
      .toBe("http://akoma.localhost:3000/invoices?learner=l1&invoice=i1&view=family");
  });

  it("never tells families the internal reason", () => {
    expect(invoiceMessage(item, guardian, options).invoice!.invoice.cancel_reason).toBeNull();
  });
});
