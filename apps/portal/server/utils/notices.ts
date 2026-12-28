import type { H3Event } from "nitro/h3";
import type { RequestEvent } from "nuxt/server";
import { MAIL_QUEUE_LIMIT } from "@athena/contracts";

export type Notice = {
  to: string;
  name: string;
  subject: string;
  heading: string;
  message: string;
  /** Name and value pairs under the message, such as the lines of an invoice. */
  rows?: [label: string, value: string][];
  /** The same, in bold below them. */
  totals?: [label: string, value: string][];
  /** The button, which leads to `path`. */
  actionLabel?: string;
  /** A page of the portal, such as `/family`. */
  path?: string;
  footnote?: string;
};

/** One pair per line, with a tab between; the notification service turns them into a table. */
function pairs(rows: [string, string][]): string {
  return rows.map(row => row.map(cell => cell.replace(/\s+/g, " ").trim()).join("\t")).join("\n");
}

/**
 * Queues an email for each notice and says which ones were accepted. They are sent in the background and tried
 * again after a fault; Settings › Email shows how each one went. Emails are in English, like all others.
 */
export async function sendNotices(event: RequestEvent, notices: Notice[]): Promise<boolean[]> {
  const tenant = await resolveTenant(event);
  const appUrl = getTenantAppUrl(event, tenant);
  const accepted: boolean[] = [];
  for (let start = 0; start < notices.length; start += MAIL_QUEUE_LIMIT) {
    const part = notices.slice(start, start + MAIL_QUEUE_LIMIT);
    let queued = true;
    try {
      await queueMail(event, {
        tenant_id: tenant.id,
        messages: part.map(notice => ({
          to: notice.to,
          template: "notice",
          data: {
            tenant_name: tenant.name,
            name: notice.name,
            subject: notice.subject,
            heading: notice.heading,
            message: notice.message,
            ...(notice.rows
              ? {
                  rows: pairs(notice.rows),
                }
              : {}),
            ...(notice.totals
              ? {
                  totals: pairs(notice.totals),
                }
              : {}),
            ...(notice.path
              ? {
                  action_label: notice.actionLabel ?? "Open Athena",
                  action_url: `${appUrl}${notice.path}`,
                }
              : {}),
            ...(notice.footnote
              ? { footnote: notice.footnote }
              : {}),
          },
        })),
      });
    }
    catch (error) {
      console.error("[portal] notices could not be queued", error);
      queued = false;
    }
    accepted.push(...part.map(() => queued));
  }
  return accepted;
}

/** Queues after the answer, for emails nobody waits for. */
export function sendNoticesLater(event: RequestEvent, notices: Notice[]): void {
  if (notices.length === 0) return;
  const sending = sendNotices(event, notices).catch((error: unknown) => {
    console.error("[portal] notices could not be sent", error);
  });
  void (event as H3Event).req.waitUntil?.(sending);
}
