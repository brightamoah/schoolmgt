import type { BillingContext, Permission } from "@athena/contracts";
import type { RequestEvent } from "nuxt/server";

type BillingRequest = {
  method: "GET" | "POST" | "PUT" | "DELETE";
  /** Path below `/internal/v1/billing/`, already URL-encoded. */
  path: string;
  body?: Record<string, unknown>;
  query?: Record<string, string | number | boolean | undefined>;
};

/**
 * Calls the fees area of academic-service (`/internal/v1/billing/**`; it moves to a dedicated
 * billing-service later). `tenant_id` always comes from the session.
 */
export function billingRequest<T>(
  event: RequestEvent,
  tenantId: string,
  request: BillingRequest,
  parse: (input: unknown) => T,
): Promise<T> {
  const params = new URLSearchParams();
  const sendsBody = request.method === "POST" || request.method === "PUT";

  if (!sendsBody) params.set("tenant_id", tenantId);
  for (const [key, value] of Object.entries(request.query ?? {})) {
    if (value !== undefined) params.set(key, String(value));
  }

  const search = params.size > 0
    ? `?${params}`
    : "";

  return callService(
    event,
    "ACADEMIC",
    `/internal/v1/billing/${request.path}${search}`,
    {
      method: request.method,
      ...(sendsBody
        ? {
            body: { ...request.body, tenant_id: tenantId },
          }
        : {}),
    },
    parse,
  );
}

/**
 * Checks the permission and the school, and builds what the billing area must not take from the
 * browser: who acts, the school's code and currency, and today's date there.
 */
export async function requireBilling(event: RequestEvent, permission: Permission, institutionId: string) {
  const session = await requirePermission(event, permission);
  const institution = await requireInstitution(event, session.tenant.id, institutionId);
  const context: BillingContext = {
    tenant_id: session.tenant.id,
    actor_user_id: session.user.id,
    institution_code: institution.code,
    currency: institution.currency,
    today: schoolToday(institution),
  };
  return { tenantId: session.tenant.id, institution, context };
}
