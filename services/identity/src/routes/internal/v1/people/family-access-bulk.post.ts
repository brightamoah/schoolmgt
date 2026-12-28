import { inviteGuardiansIdentityResponseSchema, inviteGuardiansWithSessionRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { requirePermission, requireSessionUser } from "../../../../utils/accountSession";
import { getDatabase } from "../../../../utils/db";
import { invitationMail, inviteMany } from "../../../../utils/invitations";
import { sendAuthMails } from "../../../../utils/notify";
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

  const { outcomes, inviterName, origin } = await withTenant(db, tenant.id, async (tx) => {
    const { user: actor, permissions } = await requireSessionUser(tx, input.session_id, tenant.id);
    requirePermission(permissions, "learners.manage");
    const origin = await requireTenantOrigin(tx, tenant.id, input.app_url);
    const outcomes = await inviteMany(tx, { tenantId: tenant.id, invitedByUserId: actor.id }, input.items.map(item => ({
      email: item.email,
      name: item.name,
      role: "guardian",
      subject: { type: "guardian", id: item.subject_id },
    })));
    return { outcomes, inviterName: actor.name, origin };
  });

  const invited = outcomes.filter(outcome => outcome.kind === "invited");
  sendAuthMails(event, tenant.id, invited.map(outcome =>
    invitationMail(outcome, { tenantName: tenant.name, inviterName, origin })));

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
