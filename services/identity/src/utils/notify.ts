import type { MailTemplate } from "@athena/contracts";
import type { H3Event } from "h3";
import { sendMailRequestSchema } from "@athena/contracts";
import { INTERNAL_TOKEN_HEADER } from "@athena/platform";
import { useRuntimeConfig } from "nitropack/runtime";

type ServiceBinding = {
  fetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
};

type NotifyInput = {
  tenantId: string;
  to: string;
  template: MailTemplate;
  data?: Record<string, string>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function getBinding(event: H3Event): ServiceBinding | undefined {
  if (import.meta.dev) return undefined;

  const context: unknown = event.context;
  if (!isRecord(context)) return undefined;

  const cloudflare = context["cloudflare"];
  if (!isRecord(cloudflare)) return undefined;

  const env = cloudflare["env"];
  if (!isRecord(env)) return undefined;

  const binding = env["NOTIFICATION"];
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
  const config = useRuntimeConfig(event);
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

/**
 * Authentication mail is best-effort: a delivery failure must not roll back account changes.
 * The user can request a new verification or reset link from the portal.
 */
export async function sendAuthMail(event: H3Event, input: NotifyInput): Promise<void> {
  try {
    await sendTenantMail(event, input);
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

/** `origin` must come from `requireTenantOrigin`. */
export function buildAuthLink(origin: string, path: string, token?: string): string {
  const url = new URL(path, origin);
  if (token) url.searchParams.set("token", token);
  return url.toString();
}
