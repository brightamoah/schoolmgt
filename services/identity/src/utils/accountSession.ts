import type { Permission } from "@athena/contracts";
import type { DatabaseTransaction } from "@athena/database";
import { hasPermission } from "@athena/contracts";
import { readSchoolScope, setSchoolScope } from "@athena/database";
import { HTTPError } from "nitro";
import { findActiveSession } from "../queries/identity/sessions";
import { memberPermissions, permissionsBySchool } from "./access";
import { schoolScopeOf } from "./schools";

/**
 * Resolves the signed-in user from a live session in the tenant. Run inside `withTenant`.
 * The rest of the transaction sees only this person's schools (`schools`, null for every school).
 * Throws 401 when the session is expired or revoked, or the user or membership is not active.
 */
export async function requireSessionUser(tx: DatabaseTransaction, sessionId: string, tenantId: string) {
  const session = await findActiveSession(tx, sessionId, tenantId);
  const membership = session?.user?.memberships[0];

  if (!session?.user || session.user.status !== "active" || membership?.status !== "active") {
    throw new HTTPError({
      status: 401,
      statusText: "SESSION_INVALID",
      message: "Your session has expired. Sign in again.",
    });
  }

  let schools = schoolScopeOf(membership);
  let permissions = memberPermissions(membership);
  if (schools) {
    // The portal may have left only some of their schools for this request. Nothing outside those counts.
    const asked = await readSchoolScope(tx);
    schools = schools.filter(id => !asked || asked.includes(id));
  }
  const bySchool = permissionsBySchool(membership);
  if (bySchool && schools) {
    const granted = new Set(schools.flatMap(id => bySchool[id] ?? []));
    permissions = permissions.filter(permission => granted.has(permission));
  }
  if (schools) await setSchoolScope(tx, schools);

  return {
    session,
    schools,
    user: session.user,
    membership,
    permissions,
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
