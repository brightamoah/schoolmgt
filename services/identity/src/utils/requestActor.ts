import type { DatabaseTransaction } from "@athena/database";
import type { RequestActor } from "./requests";
import { hasPermission } from "@athena/contracts";
import { listStoodInFor } from "../queries/workflow/requests";
import { requirePermission, requireSessionUser } from "./accountSession";

/** A day is enough for who stands in; the school's own clock is at most hours away. */
export function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** The signed-in member of staff, and what they may do with requests. */
export async function requireRequestActor(
  tx: DatabaseTransaction,
  session: { session_id: string; tenant_id: string },
  { manage = false }: { manage?: boolean } = {},
): Promise<RequestActor> {
  const { user, permissions } = await requireSessionUser(tx, session.session_id, session.tenant_id);
  requirePermission(permissions, manage
    ? "requests.manage"
    : "organisation.view");
  return {
    id: user.id,
    managesRequests: hasPermission(permissions, "requests.manage"),
    standsInFor: await listStoodInFor(tx, session.tenant_id, user.id, today()),
  };
}
