import type { TenantSummary } from "@athena/contracts";
import type { H3Event } from "h3";

/**
 * Origin for links in emails, built from the resolved tenant domain — never from Host or
 * X-Forwarded-Host, which a client can set. Identity re-checks the host against the tenant's
 * verified domains. In development the request port is kept so links open the local portal.
 */
export function getTenantAppUrl(event: H3Event, tenant: TenantSummary): string {
  if (!import.meta.dev) return `https://${tenant.host}`;

  const port = getRequestURL(event).port;
  return `http://${tenant.host}${port
    ? `:${port}`
    : ""}`;
}
