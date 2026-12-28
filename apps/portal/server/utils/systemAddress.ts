import type { RequestEvent } from "nuxt/server";
import { createError, getRequestHeader, getRequestURL, useRuntimeConfig } from "nuxt/server";

const MISS_TTL_MS = 60_000;
/** Until when each address is known to have no school. */
const misses = new Map<string, number>();

/** The system's own address (`NUXT_PUBLIC_I18N_BASE_URL`), or `athena.localhost` in development. */
function isSystemHost(host: string): boolean {
  if (import.meta.dev && host === "athena.localhost") return true;
  return URL.parse(String(useRuntimeConfig().public.i18n.baseUrl))?.hostname === host;
}

/** For links in the system's own emails; never taken from the request's Host header. */
export function getSystemUrl(event: RequestEvent): string {
  if (!import.meta.dev) return new URL(String(useRuntimeConfig().public.i18n.baseUrl)).origin;
  const { port } = getRequestURL(event);
  return `http://athena.localhost${port
    ? `:${port}`
    : ""}`;
}

/**
 * Finds the school of this request, or marks it as one for the system's own address when no school
 * uses that. Any other unknown address is refused.
 */
export async function resolveAddress(event: RequestEvent): Promise<void> {
  const host = (getRequestHeader(event, "host") ?? "").trim().toLowerCase().replace(/:\d+$/, "");
  // Before any school is looked up, so no school can ever answer on the console's address.
  if (isConsoleHost(host)) {
    event.context.console = true;
    event.context.systemAddress = true;
    return;
  }

  const system = isSystemHost(host);
  if (system && (misses.get(host) ?? 0) > Date.now()) {
    event.context.systemAddress = true;
    return;
  }
  try {
    await resolveTenant(event);
  }
  catch (error) {
    if (!system || (error as { statusText?: string } | null)?.statusText !== "TENANT_NOT_FOUND") throw error;
    misses.set(host, Date.now() + MISS_TTL_MS);
    event.context.systemAddress = true;
  }
}

/** For routes that only make sense where no school is. */
export function requireSystemAddress(event: RequestEvent): void {
  if (!event.context.systemAddress || event.context.console) {
    throw createError({ status: 404, statusText: "NOT_FOUND", message: "This page does not exist." });
  }
}
