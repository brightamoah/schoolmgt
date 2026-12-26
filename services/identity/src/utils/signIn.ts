import type { IdentityLoginResponse } from "@athena/contracts";
import type { DatabaseTransaction, User } from "@athena/database";
import type { H3Event } from "nitro/h3";
import { uuidv7 } from "@athena/domain-kit";
import { HTTPError } from "nitro";
import { findActiveMembership } from "../queries/identity/memberships";
import { createSession } from "../queries/identity/sessions";
import { markUserLoggedIn } from "../queries/identity/users";
import { memberPermissions } from "./access";
import { recordAudit } from "./audit";
import { getClientContext } from "./requestContext";

const SESSION_TTL_MS = 8 * 60 * 60 * 1000;

export function tenantAccessDenied() {
  return new HTTPError({
    status: 403,
    statusText: "TENANT_ACCESS_DENIED",
    message: "You do not have access to this institution.",
  });
}

/** The last step of every sign-in: the session, its audit event and what the portal needs. */
export async function openSession(
  event: H3Event,
  tx: DatabaseTransaction,
  tenantId: string,
  user: Pick<User, "id" | "email" | "name">,
  rehashedPassword?: string,
): Promise<IdentityLoginResponse> {
  const membership = await findActiveMembership(tx, user.id, tenantId);
  if (!membership) throw tenantAccessDenied();

  const sessionId = uuidv7();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  const client = getClientContext(event);
  await createSession(tx, {
    id: sessionId,
    tenantId,
    userId: user.id,
    expiresAt,
    ip: client.ip,
    userAgent: client.userAgent,
  });
  await markUserLoggedIn(tx, user.id, rehashedPassword);
  await recordAudit(event, tx, { tenantId, action: "auth_login_post", actor: user });

  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: membership.role,
      permissions: memberPermissions(membership),
      tenant_id: tenantId,
    },
    session_id: sessionId,
    expires_at: expiresAt.toISOString(),
  };
}
