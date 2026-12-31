import type { DocumentMailPreview, DocumentMailResult, MailRecipient, QueueMailRequest } from "@athena/contracts";
import type { RequestEvent } from "nuxt/server";
import { MAIL_QUEUE_LIMIT, UNREACHABLE_SHOWN } from "@athena/contracts";

type Message = QueueMailRequest["messages"][number];

/** Who would get these documents. `total` is everything that matches, which can be more than `items`. */
export function previewDocumentMail<T extends { recipients: MailRecipient[] }>(
  items: T[],
  total: number,
  learnerName: (item: T) => string,
): DocumentMailPreview {
  const unreachable = items.filter(item => item.recipients.length === 0);
  return {
    documents: items.length - unreachable.length,
    emails: items.reduce((sum, item) => sum + item.recipients.length, 0),
    beyond_limit: Math.max(0, total - items.length),
    unreachable: unreachable.length,
    unreachable_learners: [
      ...new Set(unreachable.map(learnerName)),
    ].slice(0, UNREACHABLE_SHOWN),
  };
}

/** Queues the emails of invoices or receipts, sets the toast and names the sent ones in the audit log. */
export async function sendDocumentMail<T extends { recipients: MailRecipient[] }>(
  event: RequestEvent,
  items: T[],
  options: {
    message: (item: T, recipient: MailRecipient) => Message;
    number: (item: T) => string;
    logo: string | null;
  },
): Promise<DocumentMailResult> {
  const notices = items.flatMap(item => item.recipients.map(recipient => ({
    item,
    message: options.message(item, recipient),
  })));
  const accepted = await queueInParts(event, notices.map(({ message }) => message), options.logo);
  const wanted = new Set(notices.map(({ item }) => item));
  const reached = new Set(notices.filter((_, index) => accepted[index]).map(({ item }) => item));

  const data = {
    sent: reached.size,
    emails: accepted.filter(Boolean).length,
    skipped: items.length - wanted.size,
    failed: wanted.size - reached.size,
  };
  event.context.auditLabel = [...reached].map(options.number).join(", ").slice(0, 200);
  if (data.sent === 0) event.context.auditSkip = true;
  setToast(event, data.failed > 0
    ? "failed"
    : data.sent === 0
      ? "nobody"
      : "sent", {
    params: data,
    kind: data.failed > 0 || data.sent === 0
      ? "warning"
      : "success",
  });
  return data;
}

/** Queues the emails and says which ones were accepted. */
async function queueInParts(event: RequestEvent, messages: Message[], logo: string | null): Promise<boolean[]> {
  const { id } = await resolveTenant(event);
  const accepted: boolean[] = [];
  for (let start = 0; start < messages.length; start += MAIL_QUEUE_LIMIT) {
    const part = messages.slice(start, start + MAIL_QUEUE_LIMIT);
    let queued = true;
    try {
      await queueMail(event, { tenant_id: id, messages: part, logo });
    }
    catch (error) {
      console.error("[portal] documents could not be queued", error);
      queued = false;
    }
    accepted.push(...part.map(() => queued));
  }
  return accepted;
}
