import type { SessionCheck } from "@athena/contracts";
import type { H3Event } from "h3";
import { sessionCheckResponseSchema } from "@athena/contracts";

/** How long a successful identity check is trusted before asking again. */
const SESSION_CHECK_TTL_MS = 30_000;
const SESSION_CACHE_MAX_ENTRIES = 5_000;
const sessionCache = new Map<string, { check: SessionCheck; expiresAt: number }>();

export function forgetSessionCheck(sessionId: string): void {
  sessionCache.delete(sessionId);
}

/**
 * Live state of an identity session, or null when it is expired, revoked, or the user/membership is
 * no longer active. Successful checks are cached briefly per isolate.
 */
export async function checkIdentitySession(
  event: H3Event,
  sessionId: string,
  tenantId: string,
): Promise<SessionCheck | null> {
  const cached = sessionCache.get(sessionId);
  if (cached && cached.expiresAt > Date.now() && cached.check.tenant_id === tenantId) {
    return cached.check;
  }

  try {
    const payload = await callService(
      event,
      "IDENTITY",
      `/internal/v1/auth/session/${encodeURIComponent(sessionId)}?tenant_id=${encodeURIComponent(tenantId)}`,
      { method: "GET" },
      input => sessionCheckResponseSchema.parse(input),
    );

    if (sessionCache.size >= SESSION_CACHE_MAX_ENTRIES) sessionCache.clear();
    sessionCache.set(sessionId, {
      check: payload.data,
      expiresAt: Date.now() + SESSION_CHECK_TTL_MS,
    });
    return payload.data;
  }
  catch (error) {
    if (error && typeof error === "object" && "statusCode" in error && error.statusCode === 404) {
      sessionCache.delete(sessionId);
      return null;
    }
    // Identity unavailable: fail closed for this request without clearing the cookie.
    throw error;
  }
}

/** Requires a live session; `01.session` has already validated it for this request. */
export async function requireAuthenticatedSession(event: H3Event) {
  const session = await getUserSession(event);

  if (!session.user || !session.sessionId || !session.tenant) {
    throw createError({
      statusCode: 401,
      statusMessage: "SESSION_REQUIRED",
      message: "Sign in to continue.",
    });
  }

  return {
    ...session,
    user: session.user,
    sessionId: session.sessionId,
    tenant: session.tenant,
  };
}
