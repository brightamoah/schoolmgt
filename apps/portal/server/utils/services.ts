import type { H3Event } from "h3";
import {
  CLIENT_IP_HEADER,
  CLIENT_USER_AGENT_HEADER,
  INTERNAL_TOKEN_HEADER,
} from "@athena/platform";

type ServiceBinding = {
  fetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
};

type ServiceName = "TENANT" | "IDENTITY" | "NOTIFICATION" | "TRANSLATION";

type RecordLike = Record<string, unknown>;

type CallServiceOptions = {
  method: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  /** Forward the browser's IP and user agent (identity stores them on sessions). */
  forwardClient?: boolean;
};

const SERVICE_TIMEOUT_MS = 15_000;

function isRecord(value: unknown): value is RecordLike {
  return typeof value === "object" && value !== null;
}

function isBinding(value: unknown): value is ServiceBinding {
  return isRecord(value) && typeof value.fetch === "function";
}

function stringField(detail: unknown, key: string): string | undefined {
  if (!isRecord(detail)) return undefined;
  const value = detail[key];
  return typeof value === "string" && value.length > 0
    ? value
    : undefined;
}

function getBinding(event: H3Event, name: ServiceName): ServiceBinding | undefined {
  // Local Nuxt dev uses the explicit service URLs, not Cloudflare emulated bindings.
  if (import.meta.dev) return undefined;

  const binding = getCloudflareEnv(event)?.[name];
  return isBinding(binding)
    ? binding
    : undefined;
}

function getServiceUrl(event: H3Event, name: ServiceName): string {
  const config = useRuntimeConfig(event);
  if (name === "TENANT") return config.tenantServiceUrl;
  if (name === "IDENTITY") return config.identityServiceUrl;
  if (name === "NOTIFICATION") return config.notificationServiceUrl;
  return config.translationServiceUrl;
}

/**
 * Calls an internal service through its Cloudflare service binding (production) or URL (dev),
 * always presenting the internal service token. Upstream failures are re-thrown with only the
 * stable error code and user-facing message; internal details never reach the browser.
 */
export async function callService<T>(
  event: H3Event,
  name: ServiceName,
  path: string,
  options: CallServiceOptions,
  parse: (input: unknown) => T,
): Promise<T> {
  const binding = getBinding(event, name);
  const url = binding
    ? `https://${name.toLowerCase()}.internal${path}`
    : `${getServiceUrl(event, name)}${path}`;

  const headers: Record<string, string> = {
    [INTERNAL_TOKEN_HEADER]: useRuntimeConfig(event).internalServiceToken,
  };

  if (options.body !== undefined) headers["content-type"] = "application/json";

  if (options.forwardClient) {
    const ip = getRequestIP(event, { xForwardedFor: false })
      ?? getRequestHeader(event, "cf-connecting-ip");
    const userAgent = getRequestHeader(event, "user-agent");
    if (ip) headers[CLIENT_IP_HEADER] = ip;
    if (userAgent) headers[CLIENT_USER_AGENT_HEADER] = userAgent;
  }

  const init: RequestInit = {
    method: options.method,
    headers,
    signal: AbortSignal.timeout(SERVICE_TIMEOUT_MS),
    ...(options.body !== undefined
      ? {
          body: JSON.stringify(options.body),
        }
      : {}),
  };

  let response: Response;
  try {
    response = binding
      ? await binding.fetch(url, init)
      : await fetch(url, init);
  }
  catch (error) {
    console.error(`[portal] ${name} service unreachable`, error);
    throw createError({
      statusCode: 503,
      statusMessage: "SERVICE_UNAVAILABLE",
      message: "The service is temporarily unavailable. Please try again.",
    });
  }

  if (!response.ok) {
    let detail: unknown;
    try {
      detail = await response.json();
    }
    catch {
      detail = null;
    }

    // 5xx details stay in the logs; 4xx carry a stable code and a user-facing message.
    if (response.status >= 500) {
      console.error(`[portal] ${name} ${path} failed with ${response.status}`, detail);
      throw createError({
        statusCode: 502,
        statusMessage: stringField(detail, "statusMessage") ?? "SERVICE_ERROR",
        message: "The request could not be completed. Please try again.",
      });
    }

    throw createError({
      statusCode: response.status,
      statusMessage: stringField(detail, "statusMessage") ?? "SERVICE_ERROR",
      message: stringField(detail, "message") ?? "The request could not be completed.",
    });
  }

  const body: unknown = await response.json();
  return parse(body);
}
