import type {
  Institution,
  InvoiceDesign,
  previewReceiptMailRequestSchema,
  QueueMailRequest,
  ReceiptMailItem,
} from "@athena/contracts";
import type { RequestEvent } from "nuxt/server";
import type { z } from "zod";
import { receiptMailResponseSchema } from "@athena/contracts";

/** The payments to send a receipt for, with the guardians who should get it. */
export async function loadReceiptMail(
  event: RequestEvent,
  tenantId: string,
  input: z.infer<typeof previewReceiptMailRequestSchema>,
) {
  const { data } = await billingRequest(
    event,
    tenantId,
    {
      method: "POST",
      path: "payments/mail",
      body: { institution_id: input.institution_id, selection: input.selection },
    },
    payload => receiptMailResponseSchema.parse(payload),
  );
  return data;
}

/** What the notification service needs to write the email and draw the PDF for one guardian. */
export function receiptMessage(
  { payment, owed_minor }: ReceiptMailItem,
  recipient: ReceiptMailItem["recipients"][number],
  { institution, design, note }: {
    institution: Institution;
    design: InvoiceDesign;
    note: string | null;
  },
): QueueMailRequest["messages"][number] {
  return {
    to: recipient.email,
    template: "receipt",
    receipt: {
      school: {
        name: institution.name,
        contact: schoolContactLines(institution),
      },
      recipient: recipient.name,
      note,
      // Notes typed by staff are internal.
      payment: { ...payment, note: null },
      owed_minor,
      design,
    },
  };
}
