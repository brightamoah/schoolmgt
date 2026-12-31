import { canAssignRole, idParamsSchema, invitationActionWithSessionRequestSchema, permissionsForRole } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta, HTTPError } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { findInvitationById, rotateInvitationToken } from "../../../../../../queries/identity/invitations";
import { findRoleOverride } from "../../../../../../queries/identity/roles";
import { requirePermission, requireSessionUser } from "../../../../../../utils/accountSession";
import { createInvitationToken, INVITATION_TTL_MS } from "../../../../../../utils/authTokens";
import { getDatabase } from "../../../../../../utils/db";
import { invitationMail, invitationSchools, RESEND_COOLDOWN_MS } from "../../../../../../utils/invitations";
import { sendAuthMails } from "../../../../../../utils/notify";
import { invitationStatus, toInvitation } from "../../../../../../utils/people";
import { requireSchools } from "../../../../../../utils/schools";
import { requireOpenTenant, requireTenantOrigin } from "../../../../../../utils/tenantAccess";

defineRouteMeta({
  openAPI: {
    tags: ["people"],
    summary: "Resend an invitation",
    description: "Rotates the token, extends the expiry by 7 days and emails a new link.",
    operationId: "resendInvitation",
    responses: {
      200: { description: "Invitation resent" },
      400: { description: "APP_URL_INVALID" },
      401: { description: "Session is invalid" },
      403: { description: "FORBIDDEN or ROLE_NOT_ALLOWED" },
      404: { description: "INVITATION_NOT_FOUND" },
      409: { description: "INVITATION_CLOSED: accepted or revoked" },
      429: { description: "RESEND_TOO_SOON: sent less than a minute ago" },
    },
  },
});

function tooSoon() {
  return new HTTPError({
    status: 429,
    statusText: "RESEND_TOO_SOON",
    message: "This invitation was just sent. Wait a minute before sending it again.",
  });
}

export default defineHandler(async (event) => {
  const params = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, invitationActionWithSessionRequestSchema.parse);
  const db = getDatabase(event);
  const tenant = await requireOpenTenant(db, input.tenant_id);
  const { token, tokenHash } = await createInvitationToken();

  const { invitation, schools, inviterName, origin } = await withTenant(db, tenant.id, async (tx) => {
    const { membership, permissions, schools } = await requireSessionUser(tx, input.session_id, tenant.id);
    requirePermission(permissions, "people.manage");

    const existing = await findInvitationById(tx, tenant.id, params.id);
    if (!existing) {
      throw new HTTPError({
        status: 404,
        statusText: "INVITATION_NOT_FOUND",
        message: "This invitation does not exist.",
      });
    }

    requireSchools(schools, existing.institutionIds);
    const status = invitationStatus(existing);
    if (status !== "pending" && status !== "expired") {
      throw new HTTPError({
        status: 409,
        statusText: "INVITATION_CLOSED",
        message: "This invitation was already accepted or revoked.",
      });
    }

    // Re-sending extends a grant, so the same role rule as inviting applies.
    const override = await findRoleOverride(tx, tenant.id, existing.role);
    if (!canAssignRole(
      { role: membership.role, permissions },
      null,
      {
        role: existing.role,
        permissions: permissionsForRole(existing.role, override),
      },
    )) {
      throw new HTTPError({
        status: 403,
        statusText: "ROLE_NOT_ALLOWED",
        message: "You cannot invite people with this role.",
      });
    }

    const sentBefore = new Date(Date.now() - RESEND_COOLDOWN_MS);
    if (existing.lastSentAt > sentBefore) throw tooSoon();

    const origin = await requireTenantOrigin(tx, tenant.id, input.app_url);
    const invitation = await rotateInvitationToken(tx, {
      id: existing.id,
      tenantId: tenant.id,
      tokenHash,
      expiresAt: new Date(Date.now() + INVITATION_TTL_MS),
      sentBefore,
    });
    // Lost the race to a concurrent resend (or revoke) of the same invitation.
    if (!invitation) throw tooSoon();

    return {
      invitation,
      schools: await invitationSchools(tx, tenant.id),
      inviterName: existing.invitedBy?.name ?? null,
      origin,
    };
  });

  sendAuthMails(event, tenant.id, [
    invitationMail({ invitation, token }, {
      tenantName: tenant.name,
      schools,
      inviterName,
      origin,
    }),
  ]);

  return {
    data: toInvitation(invitation, inviterName),
  };
});
