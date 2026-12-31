import type { RequestEvent } from "nuxt/server";
import { failureParamsSchema } from "@athena/contracts";
import {
  CLIENT_IP_HEADER,
  CLIENT_USER_AGENT_HEADER,
  formatSchoolScope,
  INTERNAL_TOKEN_HEADER,
  SCHOOL_SCOPE_HEADER,
} from "@athena/platform";
import { createError, getRequestHeader, getRequestIP, useRuntimeConfig } from "nuxt/server";

type ServiceBinding = {
  fetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
};

type ServiceName = "TENANT" | "IDENTITY" | "ACADEMIC" | "NOTIFICATION" | "TRANSLATION";

type RecordLike = Record<string, unknown>;

type CallServiceOptions = {
  method: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  /** Sends raw bytes (an image) instead of a JSON `body`. */
  file?: Uint8Array<ArrayBuffer>;
  /** Forward the browser's IP and user agent (identity stores them on sessions). */
  forwardClient?: boolean;
};

// In development every service starts at the same time, so the first answers can take much longer.
const SERVICE_TIMEOUT_MS = import.meta.dev
  ? 60_000
  : 15_000;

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

function getBinding(event: RequestEvent, name: ServiceName): ServiceBinding | undefined {
  // Local Nuxt dev uses the explicit service URLs, not Cloudflare emulated bindings.
  if (import.meta.dev) return undefined;

  const binding = getCloudflareEnv(event)?.[name];
  return isBinding(binding)
    ? binding
    : undefined;
}

function getServiceUrl(event: RequestEvent, name: ServiceName): string {
  const config = useRuntimeConfig();
  if (name === "TENANT") return config.tenantServiceUrl;
  if (name === "IDENTITY") return config.identityServiceUrl;
  if (name === "ACADEMIC") return config.academicServiceUrl;
  if (name === "NOTIFICATION") return config.notificationServiceUrl;
  return config.translationServiceUrl;
}

/** `callService` for JSON answers; use this directly only when the answer is a file. */
export async function fetchService(
  event: RequestEvent,
  name: ServiceName,
  path: string,
  options: CallServiceOptions,
): Promise<Response> {
  const binding = getBinding(event, name);
  if (!binding && !import.meta.dev && getCloudflareEnv(event)) {
    console.error(`[portal] the ${name} service binding is missing`);
    throw createError({
      status: 503,
      statusText: "SERVICE_UNAVAILABLE",
      message: "The service is temporarily unavailable. Please try again.",
    });
  }
  const url = binding
    ? `https://${name.toLowerCase()}.internal${path}`
    : `${getServiceUrl(event, name)}${path}`;

  const headers: Record<string, string> = {
    [INTERNAL_TOKEN_HEADER]: useRuntimeConfig().internalServiceToken,
    [SCHOOL_SCOPE_HEADER]: formatSchoolScope(requestSchools(event)),
  };

  if (options.file) headers["content-type"] = "application/octet-stream";
  else if (options.body !== undefined) headers["content-type"] = "application/json";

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
    ...(options.file
      ? { body: options.file }
      : options.body !== undefined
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
      status: 503,
      statusText: "SERVICE_UNAVAILABLE",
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

    // 5xx details stay in the logs; 4xx carry a stable code, a message and its details.
    if (response.status >= 500) {
      console.error(`[portal] ${name} ${path} failed with ${response.status}`, detail);
      throw createError({
        status: 502,
        statusText: stringField(detail, "statusText") ?? "SERVICE_ERROR",
        message: "The request could not be completed. Please try again.",
      });
    }

    const params = failureParamsSchema.safeParse(detail);
    throw createError({
      status: response.status,
      statusText: stringField(detail, "statusText") ?? "SERVICE_ERROR",
      message: stringField(detail, "message") ?? "The request could not be completed.",
      ...(params.success
        ? { data: params.data.data }
        : {}),
    });
  }

  return response;
}

/**
 * Calls an internal service through its Cloudflare service binding (production) or URL (dev),
 * always presenting the internal service token. Upstream failures are re-thrown with only the
 * stable error code and user-facing message; internal details never reach the browser.
 */
export async function callService<T>(
  event: RequestEvent,
  name: ServiceName,
  path: string,
  options: CallServiceOptions,
  parse: (input: unknown) => T,
): Promise<T> {
  const response = await fetchService(event, name, path, options);
  const body: unknown = await response.json();
  return parse(body);
}
