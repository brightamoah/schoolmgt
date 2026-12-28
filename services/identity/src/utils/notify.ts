import type { MailTemplate, QueueMailRequest } from "@athena/contracts";
import type { H3Event } from "nitro/h3";
import { MAIL_QUEUE_LIMIT, sendMailRequestSchema } from "@athena/contracts";
import { postToService } from "@athena/platform";
import { useRuntimeConfig } from "nitro/runtime-config";
import { getBindings } from "./bindings";

type NotifyInput = {
  /** Null for the system's own mail. */
  tenantId: string | null;
  to: string;
  template: MailTemplate;
  data?: Record<string, string>;
};

async function callNotification(event: H3Event, path: string, body: unknown): Promise<void> {
  const config = useRuntimeConfig();
  await postToService({
    binding: import.meta.dev
      ? undefined
      : getBindings(event).NOTIFICATION,
    baseUrl: String(config["notificationServiceUrl"] ?? ""),
    token: String(config["internalServiceToken"] ?? ""),
    path,
    body,
  });
}

/** Sends now and throws when the mail server refuses, for the few places where somebody waits for the answer. */
export async function sendTenantMail(event: H3Event, input: NotifyInput): Promise<void> {
  await callNotification(event, "/internal/v1/mail/send", sendMailRequestSchema.parse({
    tenant_id: input.tenantId,
    to: input.to,
    template: input.template,
    data: input.data ?? {},
  }));
}

/** A school's mail goes to the queue, which keeps trying. The system's own mail belongs to no school and is sent directly. */
async function queueOrSend(event: H3Event, input: NotifyInput): Promise<void> {
  if (!input.tenantId) return sendTenantMail(event, input);
  const body: QueueMailRequest = {
    tenant_id: input.tenantId,
    messages: [
      { to: input.to, template: input.template, data: input.data ?? {} },
    ],
  };
  await callNotification(event, "/internal/v1/mail/queue", body);
}

const RETRY_AFTER_MS = 2000;

/**
 * Authentication mail is best-effort: a delivery failure must not roll back account changes, and the
 * user can request a new link from the portal. It is sent after the answer, so a slow mail server keeps
 * nobody waiting and the time taken does not tell which addresses have an account.
 */
export function sendAuthMail(event: H3Event, input: NotifyInput): void {
  const delivery = deliver(event, input);
  void event.req.waitUntil?.(delivery);
}

async function deliver(event: H3Event, input: NotifyInput): Promise<void> {
  try {
    await queueOrSend(event, input).catch(async () => {
      await new Promise(resolve => setTimeout(resolve, RETRY_AFTER_MS));
      await queueOrSend(event, input);
    });
  }
  catch (error) {
    console.error("[identity] auth mail delivery failed", {
      template: input.template,
      tenantId: input.tenantId,
      error: error instanceof Error
        ? error.message
        : String(error),
    });
  }
}

/** One tenant's emails, handed to the queue in as few requests as possible. Also sent after the answer. */
export function sendAuthMails(event: H3Event, tenantId: string, messages: QueueMailRequest["messages"]): void {
  if (messages.length === 0) return;
  void event.req.waitUntil?.(deliverMany(event, tenantId, messages));
}

async function deliverMany(event: H3Event, tenantId: string, messages: QueueMailRequest["messages"]): Promise<void> {
  for (let start = 0; start < messages.length; start += MAIL_QUEUE_LIMIT) {
    const part: QueueMailRequest = {
      tenant_id: tenantId,
      messages: messages.slice(start, start + MAIL_QUEUE_LIMIT),
    };
    try {
      await callNotification(event, "/internal/v1/mail/queue", part).catch(async () => {
        await new Promise(resolve => setTimeout(resolve, RETRY_AFTER_MS));
        await callNotification(event, "/internal/v1/mail/queue", part);
      });
    }
    catch (error) {
      console.error("[identity] emails could not be queued", {
        tenantId,
        emails: part.messages.length,
        error: error instanceof Error
          ? error.message
          : String(error),
      });
    }
  }
}

/** `origin` must come from `requireTenantOrigin`, or from the portal's settings for the system's own mail. */
export function buildAuthLink(origin: string, path: string, token?: string): string {
  const url = new URL(path, origin);
  if (token) url.searchParams.set("token", token);
  return url.toString();
}
