import type { Permission } from "@athena/contracts";
import type { RequestEvent } from "nuxt/server";
import { hasPermission } from "@athena/contracts";
import { createError } from "nuxt/server";

/**
 * Requires a signed-in member whose live permissions include any of `permissions`. The owning service re-checks
 * where it can (identity resolves the actor from the session); permissions come
 * from the built-in role as the tenant changed it plus any custom roles.
 */
export async function requirePermission(event: RequestEvent, ...permissions: Permission[]) {
  const session = await requireAuthenticatedSession(event);

  if (!permissions.some(permission => hasPermission(session.user.permissions, permission))) {
    throw createError({
      status: 403,
      statusText: "FORBIDDEN",
      message: "You do not have access to this.",
    });
  }

  limitToPermission(event, permissions);
  return session;
}
