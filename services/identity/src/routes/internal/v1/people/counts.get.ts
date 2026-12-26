import type { PeopleSnapshot } from "@athena/contracts";
import { accountSessionSchema, peopleSnapshotSchema } from "@athena/contracts";

import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { listInvitations } from "../../../../queries/identity/invitations";
import { countActiveMembersByRole } from "../../../../queries/identity/memberships";
import { requirePermission, requireSessionUser } from "../../../../utils/accountSession";
import { getDatabase } from "../../../../utils/db";
import { rolesForGroup, toInvitation } from "../../../../utils/people";

defineRouteMeta({
  openAPI: {
    tags: ["people"],
    summary: "People counts",
    description: "Active staff, guardians and learner accounts, and pending invitations (with the newest four), in one call.",
    operationId: "getPeopleCounts",
    responses: {
      200: { description: "Counts" },
      401: { description: "Session is invalid" },
      403: { description: "FORBIDDEN: the role cannot view people" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: PeopleSnapshot }> => {
  const query = await getValidatedQuery(event, accountSessionSchema.parse);
  const db = getDatabase(event);

  const { byRole, open } = await withTenant(db, query.tenant_id, async (tx) => {
    const { permissions } = await requireSessionUser(tx, query.session_id, query.tenant_id);
    requirePermission(permissions, "people.view");
    // Sequential: queries in one transaction share a single connection.
    const byRole = await countActiveMembersByRole(tx, query.tenant_id);
    const open = await listInvitations(tx, query.tenant_id, false);
    return { byRole, open };
  });

  const now = new Date();
  const pending = open
    .map(row => toInvitation(row, row.invitedBy?.name ?? null, now))
    .filter(invitation => invitation.status === "pending");
  const staffRoles = new Set<string>(rolesForGroup("staff"));
  const sum = (match: (role: string) => boolean) =>
    byRole.reduce((total, row) => total + (match(row.role)
      ? row.count
      : 0), 0);

  return {
    data: peopleSnapshotSchema.parse({
      staff: sum(role => staffRoles.has(role)),
      guardians: sum(role => role === "guardian"),
      learners: sum(role => role === "learner"),
      pending_invitations: pending.length,
      recent_invitations: pending.slice(0, 4),
    }),
  };
});
