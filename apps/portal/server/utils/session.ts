import type { SessionCheck } from "@athena/contracts";
import type { RequestEvent } from "nuxt/server";
import { sessionCheckResponseSchema } from "@athena/contracts";
import { createError } from "nuxt/server";

/** How long a successful identity check is trusted before asking again. */
const SESSION_CHECK_TTL_MS = 30_000;
const SESSION_CACHE_MAX_ENTRIES = 5_000;
const sessionCache = new Map<string, { check: SessionCheck; expiresAt: number }>();

export function forgetSessionCheck(sessionId: string): void {
  sessionCache.delete(sessionId);
}

/** Forget everything after a role changes for many people at once. */
export function forgetAllSessionChecks(): void {
  sessionCache.clear();
}

/** Forget every cached check of one user, so a role change or disable applies on this isolate now. */
export function forgetUserSessionChecks(userId: string): void {
  for (const [sessionId, entry] of sessionCache) {
    if (entry.check.user_id === userId) sessionCache.delete(sessionId);
  }
}

/**
 * Live state of an identity session, or null when it is expired, revoked, or the user/membership is
 * no longer active. Successful checks are cached briefly per isolate.
 */
export async function checkIdentitySession(
  event: RequestEvent,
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
    if (error && typeof error === "object" && "status" in error && error.status === 404) {
      sessionCache.delete(sessionId);
      if ("statusText" in error && error.statusText === "ACCOUNT_BLOCKED") event.context.accountBlocked = true;
      return null;
    }
    // Identity unavailable: fail closed for this request without clearing the cookie.
    throw error;
  }
}

/** Requires a live session; `01.session` has already validated it for this request. */
export async function requireAuthenticatedSession(event: RequestEvent) {
  const session = await getUserSession(event);

  if (!session.user || !session.sessionId || !session.tenant) {
    throw createError({
      status: 401,
      statusText: "SESSION_REQUIRED",
      message: "Sign in to continue.",
    });
  }

  const everywhere = session.user.permissions ?? [];
  return {
    ...session,
    user: {
      ...session.user,
      /** In the school this request is about, once `requireInstitution` knows it. */
      get permissions() {
        return permissionsHere(event, everywhere);
      },
    },
    sessionId: session.sessionId,
    tenant: session.tenant,
  };
}
