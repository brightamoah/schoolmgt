import type {
  Institution,
  InvoiceDesign,
  InvoiceMailItem,
  previewInvoiceMailRequestSchema,
  QueueMailRequest,
} from "@athena/contracts";
import type { RequestEvent } from "nuxt/server";
import type { z } from "zod";
import { invoiceMailResponseSchema, MAIL_QUEUE_LIMIT } from "@athena/contracts";

/** The invoices to send, with the guardians who should get them. */
export async function loadInvoiceMail(
  event: RequestEvent,
  tenantId: string,
  today: string,
  input: z.infer<typeof previewInvoiceMailRequestSchema>,
) {
  const { data } = await billingRequest(
    event,
    tenantId,
    {
      method: "POST",
      path: "invoices/mail",
      body: { institution_id: input.institution_id, selection: input.selection, today },
    },
    payload => invoiceMailResponseSchema.parse(payload),
  );
  return data;
}

/** What the notification service needs to write the email and draw the PDF for one guardian. */
export function invoiceMessage(
  { invoice }: InvoiceMailItem,
  recipient: InvoiceMailItem["recipients"][number],
  { institution, design, note, appUrl }: {
    institution: Institution;
    design: InvoiceDesign;
    note: string | null;
    appUrl: string;
  },
): QueueMailRequest["messages"][number] {
  return {
    to: recipient.email,
    template: "invoice",
    invoice: {
      school: {
        name: institution.name,
        contact: schoolContactLines(institution),
      },
      recipient: recipient.name,
      note,
      // Without an account the button would only lead to a sign-in page.
      action_url: recipient.has_access
        ? `${appUrl}/invoices?learner=${invoice.learner.id}&invoice=${invoice.id}&view=family`
        : null,
      // Reasons typed by staff are internal.
      invoice: { ...invoice, cancel_reason: null },
      design,
    },
  };
}

/** Queues the emails and says which ones were accepted. */
export async function sendInvoiceMail(
  event: RequestEvent,
  messages: QueueMailRequest["messages"],
  logo: string | null,
): Promise<boolean[]> {
  const { id } = await resolveTenant(event);
  const accepted: boolean[] = [];
  for (let start = 0; start < messages.length; start += MAIL_QUEUE_LIMIT) {
    const part = messages.slice(start, start + MAIL_QUEUE_LIMIT);
    let queued = true;
    try {
      await queueMail(event, { tenant_id: id, messages: part, logo });
    }
    catch (error) {
      console.error("[portal] invoices could not be queued", error);
      queued = false;
    }
    accepted.push(...part.map(() => queued));
  }
  return accepted;
}
