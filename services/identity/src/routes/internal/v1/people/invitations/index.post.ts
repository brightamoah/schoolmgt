import { canAssignRole, createInvitationWithSessionRequestSchema, permissionsForRole } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta, HTTPError } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { createInvitation, findOpenInvitationByEmail } from "../../../../../queries/identity/invitations";
import { findMembership } from "../../../../../queries/identity/memberships";
import { findRoleOverride } from "../../../../../queries/identity/roles";
import { findUserByEmail } from "../../../../../queries/identity/users";
import { requirePermission, requireSessionUser } from "../../../../../utils/accountSession";
import {
  createInvitationToken,
  INVITATION_EXPIRES_IN,
  INVITATION_TTL_MS,
} from "../../../../../utils/authTokens";
import { getDatabase } from "../../../../../utils/db";
import { buildAuthLink, sendAuthMail } from "../../../../../utils/notify";
import { isUniqueViolation, toInvitation } from "../../../../../utils/people";
import { requireOpenTenant, requireTenantOrigin } from "../../../../../utils/tenantAccess";

defineRouteMeta({
  openAPI: {
    tags: ["people"],
    summary: "Invite a person to the tenant",
    description: "Stores only the token hash and emails a 7-day link after the transaction commits.",
    operationId: "createInvitation",
    responses: {
      200: { description: "Invitation created and emailed" },
      400: { description: "APP_URL_INVALID" },
      401: { description: "Session is invalid" },
      403: { description: "FORBIDDEN or ROLE_NOT_ALLOWED" },
      409: { description: "ALREADY_MEMBER or INVITATION_EXISTS" },
    },
  },
});

function invitationExists() {
  return new HTTPError({
    status: 409,
    statusText: "INVITATION_EXISTS",
    message: "This person already has an open invitation. Resend or revoke it instead.",
  });
}

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, createInvitationWithSessionRequestSchema.parse);
  const db = getDatabase(event);
  const tenant = await requireOpenTenant(db, input.tenant_id);
  const { token, tokenHash } = await createInvitationToken();

  const { invitation, inviterName, origin } = await withTenant(db, tenant.id, async (tx) => {
    const { user: actor, membership, permissions } = await requireSessionUser(tx, input.session_id, tenant.id);
    requirePermission(permissions, "people.manage");

    const override = await findRoleOverride(tx, tenant.id, input.role);
    if (!canAssignRole(
      { role: membership.role, permissions },
      null,
      {
        role: input.role,
        permissions: permissionsForRole(input.role, override),
      },
    )) {
      throw new HTTPError({
        status: 403,
        statusText: "ROLE_NOT_ALLOWED",
        message: "You cannot invite people with this role.",
      });
    }

    const origin = await requireTenantOrigin(tx, tenant.id, input.app_url);

    const existingUser = await findUserByEmail(tx, input.email);
    if (existingUser) {
      const existingMembership = await findMembership(tx, existingUser.id, tenant.id);
      if (existingMembership && existingMembership.status !== "invited") {
        throw new HTTPError({
          status: 409,
          statusText: "ALREADY_MEMBER",
          message: "This person is already a member of the institution.",
        });
      }
    }

    if (await findOpenInvitationByEmail(tx, tenant.id, input.email)) throw invitationExists();

    let invitation;
    try {
      invitation = await createInvitation(tx, {
        tenantId: tenant.id,
        email: input.email,
        name: input.name,
        role: input.role,
        invitedByUserId: actor.id,
        tokenHash,
        expiresAt: new Date(Date.now() + INVITATION_TTL_MS),
      });
    }
    catch (error) {
      // A concurrent invitation for the same address won the partial unique index.
      if (isUniqueViolation(error)) throw invitationExists();
      throw error;
    }
    if (!invitation) throw new Error("Invitation insert returned no row.");

    return { invitation, inviterName: actor.name, origin };
  });

  await sendAuthMail(event, {
    tenantId: tenant.id,
    to: invitation.email,
    template: "invitation",
    data: {
      tenant_name: tenant.name,
      name: invitation.name,
      inviter_name: inviterName,
      action_url: buildAuthLink(origin, "/auth/accept-invite", token),
      expires_in: INVITATION_EXPIRES_IN,
    },
  });

  return {
    data: toInvitation(invitation, inviterName),
  };
});
