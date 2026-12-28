import type { MailTemplate } from "@athena/contracts";
import type { H3Event } from "nitro/h3";
import { sendMailRequestSchema } from "@athena/contracts";
import { INTERNAL_TOKEN_HEADER } from "@athena/platform";
import { useRuntimeConfig } from "nitro/runtime-config";
import { getBindings } from "./bindings";

type ServiceBinding = {
  fetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
};

type NotifyInput = {
  /** Null for the system's own mail. */
  tenantId: string | null;
  to: string;
  template: MailTemplate;
  data?: Record<string, string>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function getBinding(event: H3Event): ServiceBinding | undefined {
  if (import.meta.dev) return undefined;

  const binding = getBindings(event).NOTIFICATION;
  return isRecord(binding) && typeof binding["fetch"] === "function"
    ? (binding as ServiceBinding)
    : undefined;
}

function errorMessage(detail: unknown): string | undefined {
  if (!isRecord(detail)) return undefined;
  const message = detail["message"];
  return typeof message === "string" && message.length > 0
    ? message
    : undefined;
}

export async function sendTenantMail(event: H3Event, input: NotifyInput): Promise<void> {
  const body = sendMailRequestSchema.parse({
    tenant_id: input.tenantId,
    to: input.to,
    template: input.template,
    data: input.data ?? {},
  });

  const binding = getBinding(event);
  const config = useRuntimeConfig();
  const baseUrl = binding
    ? "https://notification.internal"
    : String(config["notificationServiceUrl"] ?? "");

  if (!binding && !baseUrl) {
    throw new Error("No notification service URL or binding is configured.");
  }

  const init: RequestInit = {
    method: "POST",
    headers: {
      "content-type": "application/json",
      [INTERNAL_TOKEN_HEADER]: String(config["internalServiceToken"] ?? ""),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  };
  const url = `${baseUrl}/internal/v1/mail/send`;
  const response = binding
    ? await binding.fetch(url, init)
    : await fetch(url, init);

  if (!response.ok) {
    let detail: unknown;
    try {
      detail = await response.json();
    }
    catch {
      detail = null;
    }

    throw new Error(
      errorMessage(detail) ?? `Notification service returned ${response.status}.`,
    );
  }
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
    await sendTenantMail(event, input).catch(async () => {
      await new Promise(resolve => setTimeout(resolve, RETRY_AFTER_MS));
      await sendTenantMail(event, input);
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

/** `origin` must come from `requireTenantOrigin`, or from the portal's settings for the system's own mail. */
export function buildAuthLink(origin: string, path: string, token?: string): string {
  const url = new URL(path, origin);
  if (token) url.searchParams.set("token", token);
  return url.toString();
}
