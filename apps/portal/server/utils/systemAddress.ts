import type { RequestEvent } from "nuxt/server";
import { getRequestHeader, useRuntimeConfig } from "nuxt/server";

const MISS_TTL_MS = 60_000;
/** Until when each address is known to have no school. */
const misses = new Map<string, number>();

/** The system's own address (`NUXT_PUBLIC_I18N_BASE_URL`), or `athena.localhost` in development. */
function isSystemHost(host: string): boolean {
  if (import.meta.dev && host === "athena.localhost") return true;
  return URL.parse(String(useRuntimeConfig().public.i18n.baseUrl))?.hostname === host;
}

/**
 * Finds the school of this request, or marks it as one for the system's own address when no school
 * uses that. Any other unknown address is refused.
 */
export async function resolveAddress(event: RequestEvent): Promise<void> {
  const host = (getRequestHeader(event, "host") ?? "").trim().toLowerCase().replace(/:\d+$/, "");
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
