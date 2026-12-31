import type { Invitee, InviteOutcome } from "../../../../../utils/invitations";
import { canAssignRole, invitePeopleResponseSchema, invitePeopleWithSessionRequestSchema, permissionsForRole } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { findRoleOverride } from "../../../../../queries/identity/roles";
import { listSchoolIds } from "../../../../../queries/identity/schools";
import { requirePermission, requireSessionUser } from "../../../../../utils/accountSession";
import { getDatabase } from "../../../../../utils/db";
import { invitationMail, invitationSchools, inviteMany } from "../../../../../utils/invitations";
import { sendAuthMails } from "../../../../../utils/notify";
import { chooseSchools } from "../../../../../utils/schools";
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

  const { outcomes, schools, inviterName, origin } = await withTenant(db, tenant.id, async (tx) => {
    const { user: actor, membership, permissions, schools } = await requireSessionUser(tx, input.session_id, tenant.id);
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
    const all = await listSchoolIds(tx, tenant.id);
    const refused = new Map<(typeof input.items)[number], InviteOutcome>();
    const allowed = input.items.flatMap((item): { item: typeof item; invitee: Invitee }[] => {
      if (!assignable.get(item.role)) {
        refused.set(item, { kind: "refused", code: "ROLE_NOT_ALLOWED" });
        return [];
      }
      const { email, name, role } = item;
      // Tenant administrators have every school, so nothing is chosen for them.
      if (role === "tenant_admin") {
        return [
          {
            item,
            invitee: {
              email,
              name,
              role,
              institutionIds: [],
            },
          },
        ];
      }
      const choice = chooseSchools({ scope: schools, all, requested: item.institution_ids });
      if (!choice.ok) {
        refused.set(item, { kind: "refused", code: choice.code });
        return [];
      }
      return [
        {
          item,
          invitee: {
            email,
            name,
            role,
            institutionIds: choice.institutionIds,
          },
        },
      ];
    });
    const answers = await inviteMany(
      tx,
      { tenantId: tenant.id, invitedByUserId: actor.id, schools },
      allowed.map(entry => entry.invitee),
    );
    const byItem = new Map(allowed.map((entry, index) => [entry.item, answers[index]!]));
    return {
      outcomes: input.items.map(item => byItem.get(item) ?? refused.get(item)!),
      schools: await invitationSchools(tx, tenant.id),
      inviterName: actor.name,
      origin,
    };
  });

  const invited = outcomes.filter(outcome => outcome.kind === "invited");
  sendAuthMails(event, tenant.id, invited.map(outcome =>
    invitationMail(outcome, {
      tenantName: tenant.name,
      schools,
      inviterName,
      origin,
    })));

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
