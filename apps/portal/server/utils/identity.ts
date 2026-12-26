import type { IdentityLoginResponse, TenantSummary } from "@athena/contracts";
import type { RequestEvent } from "nuxt/server";

type IdentityRequest = {
  method: "GET" | "POST" | "PUT" | "DELETE";
  /** Path below `/internal/v1/`, already URL-encoded. */
  path: string;
  body?: Record<string, unknown>;
  query?: Record<string, string | number | undefined>;
};

/** Calls identity-service as the signed-in person; it checks their live permissions again. */
export function identityRequest<T>(
  event: RequestEvent,
  session: { sessionId: string; tenant: { id: string } },
  { method, path, body, query }: IdentityRequest,
  parse: (input: unknown) => T,
): Promise<T> {
  const actor = { tenant_id: session.tenant.id, session_id: session.sessionId };
  const sendsBody = method === "POST" || method === "PUT";
  const params = new URLSearchParams(sendsBody
    ? {}
    : actor);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined) params.set(key, String(value));
  }
  const search = params.size > 0
    ? `?${params}`
    : "";
  return callService(
    event,
    "IDENTITY",
    `/internal/v1/${path}${search}`,
    {
      method,
      ...(sendsBody
        ? {
            body: {
              ...body,
              ...actor,
            },
          }
        : {}),
    },
    parse,
  );
}

/** Seals a fresh session cookie after identity accepted a sign-in. */
export async function startPortalSession(
  event: RequestEvent,
  tenant: Pick<TenantSummary, "id" | "slug">,
  identity: IdentityLoginResponse,
) {
  const user = {
    id: identity.user.id,
    email: identity.user.email,
    name: identity.user.name,
    role: identity.user.role,
    permissions: identity.user.permissions,
    tenantId: tenant.id,
    tenantSlug: tenant.slug,
  };

  // A fresh cookie on every login (no session fixation): the sealed value is fully replaced.
  await replaceUserSession(event, {
    user,
    sessionId: identity.session_id,
    loggedInAt: new Date().toISOString(),
    expiresAt: identity.expires_at,
    // Only the id: the full tenant can hold an uploaded logo, far over the 4 KB cookie limit.
    tenant: { id: tenant.id },
  });

  return { user, expires_at: identity.expires_at };
}
