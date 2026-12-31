import { canAssignRole, idParamsSchema, permissionsForRole, updatedInvitationResponseSchema, updateInvitationWithSessionRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta, HTTPError } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { findInvitationById, revokeInvitation } from "../../../../../../queries/identity/invitations";
import { findRoleOverride } from "../../../../../../queries/identity/roles";
import { requirePermission, requireSessionUser } from "../../../../../../utils/accountSession";
import { getDatabase } from "../../../../../../utils/db";
import { invitationMail, invitationSchools, inviteMany } from "../../../../../../utils/invitations";
import { sendAuthMails } from "../../../../../../utils/notify";
import { invitationStatus, toInvitation } from "../../../../../../utils/people";
import { requireSchools, resolveSchools } from "../../../../../../utils/schools";
import { requireOpenTenant, requireTenantOrigin } from "../../../../../../utils/tenantAccess";

defineRouteMeta({
  openAPI: {
    tags: ["people"],
    summary: "Correct an invitation",
    description:
      "Revokes the open invitation and sends a new one to the corrected address, in one transaction: the old link "
      + "stops working exactly when the new one exists. A refusal leaves the old invitation as it was.",
    operationId: "updateInvitation",
    responses: {
      200: { description: "The new invitation" },
      400: { description: "APP_URL_INVALID" },
      401: { description: "Session is invalid" },
      403: { description: "FORBIDDEN or ROLE_NOT_ALLOWED" },
      404: { description: "INVITATION_NOT_FOUND" },
      409: { description: "INVITATION_CLOSED, ALREADY_MEMBER, ACCOUNT_DISABLED or INVITATION_EXISTS" },
    },
  },
});

const refusals: Record<string, string> = {
  ALREADY_MEMBER: "This person is already a member of the institution.",
  MEMBER_ELSEWHERE: "This person already belongs to another school here. Ask a tenant administrator to add your school.",
  ACCOUNT_DISABLED: "This person's account is disabled. An administrator can enable it under People.",
  INVITATION_EXISTS: "This email address already has an open invitation.",
};

function closed() {
  return new HTTPError({
    status: 409,
    statusText: "INVITATION_CLOSED",
    message: "This invitation was already accepted or revoked.",
  });
}

export default defineHandler(async (event) => {
  const params = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, updateInvitationWithSessionRequestSchema.parse);
  const db = getDatabase(event);
  const tenant = await requireOpenTenant(db, input.tenant_id);

  const result = await withTenant(db, tenant.id, async (tx) => {
    const { user: actor, membership, permissions, schools } = await requireSessionUser(tx, input.session_id, tenant.id);
    requirePermission(permissions, "people.manage");

    const existing = await findInvitationById(tx, tenant.id, params.id);
    if (!existing) {
      throw new HTTPError({
        status: 404,
        statusText: "INVITATION_NOT_FOUND",
        message: "This invitation does not exist.",
      });
    }
    const status = invitationStatus(existing);
    if (status !== "pending" && status !== "expired") throw closed();
    requireSchools(schools, existing.institutionIds);

    const subject = existing.subjectType && existing.subjectId
      ? { type: existing.subjectType, id: existing.subjectId }
      : undefined;
    const role = subject || !input.role
      ? existing.role
      : input.role;
    // Both the role it had and the one it gets must be within the actor's reach.
    for (const checked of new Set([existing.role, role])) {
      const override = await findRoleOverride(tx, tenant.id, checked);
      if (!canAssignRole(
        { role: membership.role, permissions },
        null,
        {
          role: checked,
          permissions: permissionsForRole(checked, override),
        },
      )) {
        throw new HTTPError({
          status: 403,
          statusText: "ROLE_NOT_ALLOWED",
          message: "You cannot invite people with this role.",
        });
      }
    }
    const origin = await requireTenantOrigin(tx, tenant.id, input.app_url);

    // A family's schools follow from the learner; tenant administrators have all.
    const institutionIds = subject
      ? existing.institutionIds
      : role === "tenant_admin"
        ? []
        : await resolveSchools(tx, tenant.id, {
            scope: schools,
            requested: input.institution_ids ?? existing.institutionIds,
          });

    // Accepted or revoked in the meantime: the conditional update decides who was first.
    if (!await revokeInvitation(tx, tenant.id, existing.id)) throw closed();
    const [outcome] = await inviteMany(tx, { tenantId: tenant.id, invitedByUserId: actor.id, schools }, [
      {
        email: input.email,
        name: input.name,
        role: role as NonNullable<typeof input.role>,
        institutionIds,
        ...(subject
          ? { subject }
          : {}),
      },
    ]);
    if (outcome?.kind !== "invited") {
      const code = outcome?.kind === "refused"
        ? outcome.code
        : "ALREADY_MEMBER";
      // Thrown inside the transaction, so the old invitation stays open.
      throw new HTTPError({ status: 409, statusText: code, message: refusals[code] ?? "This person cannot be invited." });
    }
    return {
      outcome,
      schools: await invitationSchools(tx, tenant.id),
      origin,
      inviterName: actor.name,
      previousEmail: existing.email,
    };
  });

  const { outcome, schools, origin, inviterName, previousEmail } = result;
  const { invitation } = outcome;
  sendAuthMails(event, tenant.id, [
    invitationMail(outcome, {
      tenantName: tenant.name,
      schools,
      inviterName,
      origin,
    }),
  ]);

  return updatedInvitationResponseSchema.parse({
    data: toInvitation(invitation, inviterName),
    guardian: invitation.subjectType === "guardian" && invitation.subjectId && invitation.email !== previousEmail
      ? { id: invitation.subjectId, previous_email: previousEmail }
      : null,
  });
});
