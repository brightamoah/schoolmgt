import type { TenantSummary } from "@athena/contracts";
import type { H3Event } from "h3";
import { tenantSummaryEnvelopeSchema } from "@athena/contracts";

const TENANT_CACHE_TTL_MS = 60_000;
const TENANT_CACHE_MAX_ENTRIES = 500;
const tenantCache = new Map<string, { tenant: TenantSummary; expiresAt: number }>();

function requestHost(event: H3Event): string {
  return (getRequestHeader(event, "host") ?? "").trim().toLowerCase();
}

/**
 * Resolves the tenant from the Host header (cached per isolate for 60 s, so a suspension or domain
 * removal takes effect within a minute).
 */
export async function resolveTenant(event: H3Event): Promise<TenantSummary> {
  if (event.context.tenant) return event.context.tenant;

  const host = requestHost(event);
  const cached = tenantCache.get(host);

  if (cached && cached.expiresAt > Date.now()) {
    event.context.tenant = cached.tenant;
    return cached.tenant;
  }

  const payload = await callService(
    event,
    "TENANT",
    `/internal/v1/tenants/resolve?host=${encodeURIComponent(host)}`,
    { method: "GET" },
    input => tenantSummaryEnvelopeSchema.parse(input),
  );

  if (tenantCache.size >= TENANT_CACHE_MAX_ENTRIES) {
    const oldest = tenantCache.keys().next().value;
    if (oldest !== undefined) tenantCache.delete(oldest);
  }
  tenantCache.set(host, {
    tenant: payload.data,
    expiresAt: Date.now() + TENANT_CACHE_TTL_MS,
  });

  event.context.tenant = payload.data;
  return payload.data;
}
