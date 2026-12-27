import type { H3Event } from "nitro/h3";
import type { RequestEvent } from "nuxt/server";
import { MAIL_BATCH, sendNoticesResponseSchema } from "@athena/contracts";

export type Notice = {
  to: string;
  name: string;
  subject: string;
  heading: string;
  message: string;
  actionLabel: string;
  /** A page of the portal, such as `/family`. */
  path: string;
  footnote?: string;
};

/** Connections to the school's mail server at the same time. */
const PARALLEL = 4;

/** Emails each notice and says which ones were accepted. Emails are in English, like all others. */
export async function sendNotices(event: RequestEvent, notices: Notice[]): Promise<boolean[]> {
  const tenant = await resolveTenant(event);
  const appUrl = getTenantAppUrl(event, tenant);
  const sent = notices.map(() => false);
  const starts = Array.from({
    length: Math.ceil(notices.length / MAIL_BATCH),
  }, (_, index) => index * MAIL_BATCH);

  async function work() {
    for (let start = starts.shift(); start !== undefined; start = starts.shift()) {
      const batch = notices.slice(start, start + MAIL_BATCH);
      try {
        const { data } = await callService(
          event,
          "NOTIFICATION",
          "/internal/v1/mail/notices",
          {
            method: "POST",
            body: {
              tenant_id: tenant.id,
              notices: batch.map(notice => ({
                to: notice.to,
                data: {
                  tenant_name: tenant.name,
                  name: notice.name,
                  subject: notice.subject,
                  heading: notice.heading,
                  message: notice.message,
                  action_label: notice.actionLabel,
                  action_url: `${appUrl}${notice.path}`,
                  ...(notice.footnote
                    ? { footnote: notice.footnote }
                    : {}),
                },
              })),
            },
          },
          payload => sendNoticesResponseSchema.parse(payload),
        );
        data.sent.forEach((accepted, index) => (sent[start + index] = accepted));
      }
      catch (error) {
        console.error("[portal] notices could not be sent", error);
      }
    }
  }
  await Promise.all(Array.from({ length: PARALLEL }, work));
  return sent;
}

/** Sends after the answer, for emails nobody waits for. */
export function sendNoticesLater(event: RequestEvent, notices: Notice[]): void {
  if (notices.length === 0) return;
  const sending = sendNotices(event, notices).catch((error: unknown) => {
    console.error("[portal] notices could not be sent", error);
  });
  void (event as H3Event).req.waitUntil?.(sending);
}
