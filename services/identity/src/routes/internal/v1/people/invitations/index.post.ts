import { canAssignRole, invitePeopleResponseSchema, invitePeopleWithSessionRequestSchema, permissionsForRole } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { findRoleOverride } from "../../../../../queries/identity/roles";
import { requirePermission, requireSessionUser } from "../../../../../utils/accountSession";
import { getDatabase } from "../../../../../utils/db";
import { invitationMail, inviteMany } from "../../../../../utils/invitations";
import { sendAuthMails } from "../../../../../utils/notify";
import { requireOpenTenant, requireTenantOrigin } from "../../../../../utils/tenantAccess";

defineRouteMeta({
  openAPI: {
    tags: ["people"],
    summary: "Invite one or many people to the tenant",
    description:
      "Stores only the token hashes and queues a 7-day link for each after the transaction commits. People who "
      + "cannot be invited are listed with a reason and do not stop the others.",
    operationId: "invitePeople",
    responses: {
      200: { description: "How many were invited, and who was not" },
      400: { description: "APP_URL_INVALID" },
      401: { description: "Session is invalid" },
      403: { description: "FORBIDDEN" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, invitePeopleWithSessionRequestSchema.parse);
  const db = getDatabase(event);
  const tenant = await requireOpenTenant(db, input.tenant_id);

  const { outcomes, inviterName, origin } = await withTenant(db, tenant.id, async (tx) => {
    const { user: actor, membership, permissions } = await requireSessionUser(tx, input.session_id, tenant.id);
    requirePermission(permissions, "people.manage");
    const origin = await requireTenantOrigin(tx, tenant.id, input.app_url);

    const assignable = new Map<string, boolean>();
    for (const role of new Set(input.items.map(item => item.role))) {
      const override = await findRoleOverride(tx, tenant.id, role);
      assignable.set(role, canAssignRole(
        { role: membership.role, permissions },
        null,
        {
          role,
          permissions: permissionsForRole(role, override),
        },
      ));
    }
    const allowed = input.items.filter(item => assignable.get(item.role));
    const answers = await inviteMany(tx, { tenantId: tenant.id, invitedByUserId: actor.id }, allowed);
    const byItem = new Map(allowed.map((item, index) => [item, answers[index]!]));
    return {
      outcomes: input.items.map(item => byItem.get(item) ?? { kind: "refused" as const, code: "ROLE_NOT_ALLOWED" as const }),
      inviterName: actor.name,
      origin,
    };
  });

  const invited = outcomes.filter(outcome => outcome.kind === "invited");
  sendAuthMails(event, tenant.id, invited.map(outcome =>
    invitationMail(outcome, { tenantName: tenant.name, inviterName, origin })));

  return invitePeopleResponseSchema.parse({
    data: {
      invited: invited.length,
      refused: outcomes.flatMap((outcome, index) => outcome.kind === "refused"
        ? [
            { index, name: input.items[index]!.name, code: outcome.code },
          ]
        : []),
    },
  });
});
