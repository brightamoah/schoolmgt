import { inviteGuardiansIdentityResponseSchema, inviteGuardiansWithSessionRequestSchema } from "@athena/contracts";
import { acrossSchools, withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { addFamilySchools } from "../../../../queries/identity/schools";
import { requirePermission, requireSessionUser } from "../../../../utils/accountSession";
import { getDatabase } from "../../../../utils/db";
import { invitationMail, invitationSchools, inviteMany } from "../../../../utils/invitations";
import { sendAuthMails } from "../../../../utils/notify";
import { requireSchools } from "../../../../utils/schools";
import { requireOpenTenant, requireTenantOrigin } from "../../../../utils/tenantAccess";

defineRouteMeta({
  openAPI: {
    tags: ["people"],
    summary: "Invite many guardians to the portal",
    description:
      "The same rules as `inviteFamily`, for many guardians in one transaction. Whoever has an account here already "
      + "is returned to be linked; whoever cannot be invited is listed with a reason.",
    operationId: "inviteGuardians",
    responses: {
      200: { description: "Who was invited, who can be linked and who was refused" },
      400: { description: "APP_URL_INVALID" },
      401: { description: "Session is invalid" },
      403: { description: "FORBIDDEN" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, inviteGuardiansWithSessionRequestSchema.parse);
  const db = getDatabase(event);
  const tenant = await requireOpenTenant(db, input.tenant_id);

  const { outcomes, schools, inviterName, origin } = await withTenant(db, tenant.id, async (tx) => {
    const { user: actor, permissions, schools } = await requireSessionUser(tx, input.session_id, tenant.id);
    requirePermission(permissions, "learners.manage");
    const origin = await requireTenantOrigin(tx, tenant.id, input.app_url);
    const familySchools = [
      ...new Set(input.items.flatMap(item => item.institution_ids)),
    ];
    requireSchools(schools, familySchools);
    const outcomes = await inviteMany(tx, { tenantId: tenant.id, invitedByUserId: actor.id, schools }, input.items.map(item => ({
      email: item.email,
      name: item.name,
      role: "guardian",
      institutionIds: item.institution_ids,
      subject: { type: "guardian", id: item.subject_id },
    })));
    // Accounts that only need linking, grouped by school so there is one update per school.
    await acrossSchools(tx, async () => {
      for (const school of familySchools) {
        const userIds = outcomes.flatMap((outcome, index) =>
          outcome.kind === "linked" && input.items[index]!.institution_ids.includes(school)
            ? [outcome.userId]
            : []);
        await addFamilySchools(tx, tenant.id, userIds, [school]);
      }
    });
    return {
      outcomes,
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

  return inviteGuardiansIdentityResponseSchema.parse({
    data: {
      invited: invited.length,
      linked: outcomes.flatMap((outcome, index) => outcome.kind === "linked"
        ? [
            { subject_id: input.items[index]!.subject_id, user_id: outcome.userId },
          ]
        : []),
      refused: outcomes.flatMap((outcome, index) => outcome.kind === "refused"
        ? [
            { subject_id: input.items[index]!.subject_id, name: input.items[index]!.name, code: outcome.code },
          ]
        : []),
    },
  });
});
