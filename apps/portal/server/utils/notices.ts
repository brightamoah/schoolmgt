import type { H3Event } from "nitro/h3";
import type { RequestEvent } from "nuxt/server";
import { MAIL_QUEUE_LIMIT } from "@athena/contracts";

export type Notice = {
  to: string;
  name: string;
  subject: string;
  heading: string;
  message: string;
  /** The button, which leads to `path`. */
  actionLabel?: string;
  /** A page of the portal, such as `/family`. */
  path?: string;
  footnote?: string;
};

/**
 * Queues an email for each notice, in the name of `school`, and says which ones were accepted. They are sent in the background and tried
 * again after a fault; Settings › Email shows how each one went. Emails are in English, like all others.
 */
export async function sendNotices(event: RequestEvent, school: string, notices: Notice[]): Promise<boolean[]> {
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
            tenant_name: school,
            name: notice.name,
            subject: notice.subject,
            heading: notice.heading,
            message: notice.message,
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
export function sendNoticesLater(event: RequestEvent, school: string, notices: Notice[]): void {
  if (notices.length === 0) return;
  const sending = sendNotices(event, school, notices).catch((error: unknown) => {
    console.error("[portal] notices could not be sent", error);
  });
  void (event as H3Event).req.waitUntil?.(sending);
}
