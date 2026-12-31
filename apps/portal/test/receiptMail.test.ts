import type { Institution, ReceiptMailItem } from "@athena/contracts";
import { DEFAULT_INVOICE_DESIGN } from "@athena/contracts";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { schoolContactLines } from "../shared/utils/schoolContact";

const guardian = (name: string) => ({ email: `${name}@akoma.localhost`, name, has_access: false });
function item(number: string, learner: string, recipients: string[]): ReceiptMailItem {
  return {
    payment: {
      receipt_number: number,
      note: "Typed by staff",
      learner: { name: learner },
    },
    owed_minor: 80_000,
    recipients: recipients.map(guardian),
  } as unknown as ReceiptMailItem;
}
const items = [
  item("RCT-1", "Kofi", ["ama", "yaw"]),
  item("RCT-2", "Esi", []),
  item("RCT-3", "Esi", []),
];
const institution = { name: "Akoma Learning Centre", phone: "+233 20 000 0000" } as unknown as Institution;

const queueMail = vi.fn();
const setToast = vi.fn();
let receiptMessage: typeof import("../server/utils/receiptMail").receiptMessage;
let mail: typeof import("../server/utils/documentMail");
beforeAll(async () => {
  vi.stubGlobal("schoolContactLines", schoolContactLines);
  vi.stubGlobal("resolveTenant", async () => ({ id: "t1" }));
  vi.stubGlobal("queueMail", queueMail);
  vi.stubGlobal("setToast", setToast);
  ({ receiptMessage } = await import("../server/utils/receiptMail"));
  mail = await import("../server/utils/documentMail");
});
beforeEach(() => {
  queueMail.mockReset();
  setToast.mockReset();
});

function send(some: ReceiptMailItem[]) {
  const event = { context: {} as Record<string, unknown> };
  const result = mail.sendDocumentMail(event as never, some, {
    message: (one, recipient) => receiptMessage(one, recipient, { institution, design: DEFAULT_INVOICE_DESIGN, note: null }),
    number: one => one.payment.receipt_number,
    logo: null,
  });
  return result.then(data => ({ data, context: event.context }));
}

describe("receipts by email", () => {
  it("carries the design of the settings and the balance, but no staff note", () => {
    const design = { ...DEFAULT_INVOICE_DESIGN, layout: "modern" as const, receipt_paper_size: "a6" as const };
    const message = receiptMessage(items[0]!, guardian("ama"), { institution, design, note: "Thanks" });
    expect(message).toMatchObject({ to: "ama@akoma.localhost", template: "receipt" });
    expect(message.receipt).toMatchObject({
      design,
      owed_minor: 80_000,
      note: "Thanks",
      recipient: "ama",
    });
    expect(message.receipt!.payment.note).toBeNull();
  });

  it("shows first who gets one and who cannot be reached", () => {
    expect(mail.previewDocumentMail(items, 5, one => one.payment.learner.name)).toEqual({
      documents: 1,
      emails: 2,
      beyond_limit: 2,
      unreachable: 2,
      unreachable_learners: ["Esi"],
    });
  });

  it("sends one email per guardian and names the receipts in the audit log", async () => {
    const { data, context } = await send(items);
    expect(data).toEqual({
      sent: 1,
      emails: 2,
      skipped: 2,
      failed: 0,
    });
    expect(queueMail).toHaveBeenCalledOnce();
    expect(context.auditLabel).toBe("RCT-1");
    expect(setToast.mock.calls[0]![1]).toBe("sent");
  });

  it("says so when nobody can be reached or the queue refuses", async () => {
    const nobody = await send(items.slice(1));
    expect(nobody.data.sent).toBe(0);
    expect(nobody.context.auditSkip).toBe(true);
    expect(setToast.mock.calls[0]![1]).toBe("nobody");

    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    queueMail.mockRejectedValueOnce(new Error("down"));
    const refused = await send(items);
    expect(refused.data).toEqual({
      sent: 0,
      emails: 0,
      skipped: 2,
      failed: 1,
    });
    expect(setToast.mock.calls[1]![1]).toBe("failed");
  });
});
