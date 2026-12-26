import type { Permission } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { hasPermission } from "@athena/contracts";
import { HTTPError } from "nitro";
import { findActiveSession } from "../queries/identity/sessions";
import { memberPermissions } from "./access";

/**
 * Resolves the signed-in user from a live session in the tenant. Run inside `withTenant`.
 * Throws 401 when the session is expired or revoked, or the user or membership is not active.
 */
export async function requireSessionUser(tx: DbClient, sessionId: string, tenantId: string) {
  const session = await findActiveSession(tx, sessionId, tenantId);
  const membership = session?.user?.memberships[0];

  if (!session?.user || session.user.status !== "active" || membership?.status !== "active") {
    throw new HTTPError({
      status: 401,
      statusText: "SESSION_INVALID",
      message: "Your session has expired. Sign in again.",
    });
  }

  return {
    session,
    user: session.user,
    membership,
    permissions: memberPermissions(membership),
  };
}

/** Rejects the actor with 403 unless they hold one of the required permissions. */
export function requirePermission(granted: readonly Permission[], ...required: Permission[]): void {
  if (!required.some(permission => hasPermission(granted, permission))) {
    throw new HTTPError({
      status: 403,
      statusText: "FORBIDDEN",
      message: "You do not have permission to do this.",
    });
  }
}
