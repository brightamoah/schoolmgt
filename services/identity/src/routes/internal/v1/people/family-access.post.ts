import { inviteFamilyWithSessionRequestSchema } from "@athena/contracts";
import { acrossSchools, withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta, HTTPError } from "nitro";
import { readValidatedBody } from "nitro/h3";
import {
  createInvitation,
  findOpenInvitationByEmail,
  rotateInvitationToken,
} from "../../../../queries/identity/invitations";
import { findMembership } from "../../../../queries/identity/memberships";
import { addFamilySchools } from "../../../../queries/identity/schools";
import { findUserByEmail } from "../../../../queries/identity/users";
import { requirePermission, requireSessionUser } from "../../../../utils/accountSession";
import { createInvitationToken, INVITATION_TTL_MS } from "../../../../utils/authTokens";
import { getDatabase } from "../../../../utils/db";
import { invitationMail, invitationSchools } from "../../../../utils/invitations";
import { sendAuthMails } from "../../../../utils/notify";
import { isUniqueViolation } from "../../../../utils/people";
import { requireSchools } from "../../../../utils/schools";
import { requireOpenTenant, requireTenantOrigin } from "../../../../utils/tenantAccess";

const RESEND_COOLDOWN_MS = 60 * 1000;

defineRouteMeta({
  openAPI: {
    tags: ["people"],
    summary: "Invite a guardian or learner to the portal",
    description:
      "Needs `learners.manage`: the guardian and learner roles carry no staff access. Returns the user when the "
      + "address already belongs to an active member (a parent who also works here); otherwise emails an invitation, "
      + "or sends the open one for the same record again.",
    operationId: "inviteFamily",
    responses: {
      200: { description: "User to link, or invitation sent" },
      400: { description: "APP_URL_INVALID" },
      401: { description: "Session is invalid" },
      403: { description: "FORBIDDEN" },
      409: { description: "ACCOUNT_DISABLED or INVITATION_EXISTS" },
      429: { description: "RESEND_TOO_SOON" },
    },
  },
});

function invitationExists() {
  return new HTTPError({
    status: 409,
    statusText: "INVITATION_EXISTS",
    message: "This email address already has an open invitation for someone else.",
  });
}

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, inviteFamilyWithSessionRequestSchema.parse);
  const db = getDatabase(event);
  const tenant = await requireOpenTenant(db, input.tenant_id);
  const { token, tokenHash } = await createInvitationToken();
  const expiresAt = new Date(Date.now() + INVITATION_TTL_MS);

  const result = await withTenant(db, tenant.id, async (tx) => {
    const { user: actor, permissions, schools } = await requireSessionUser(tx, input.session_id, tenant.id);
    requirePermission(permissions, "learners.manage");
    const origin = await requireTenantOrigin(tx, tenant.id, input.app_url);

    requireSchools(schools, input.institution_ids);
    const user = await findUserByEmail(tx, input.email);
    const membership = user
      ? await acrossSchools(tx, () => findMembership(tx, user.id, tenant.id))
      : null;
    if (membership?.status === "disabled") {
      throw new HTTPError({
        status: 409,
        statusText: "ACCOUNT_DISABLED",
        message: "This person's account is disabled. An administrator can enable it under People.",
      });
    }
    // Only an address its owner has confirmed may be linked without an invitation.
    if (user?.emailVerifiedAt && membership?.status === "active") {
      await acrossSchools(tx, () => addFamilySchools(tx, tenant.id, [user.id], input.institution_ids));
      return { userId: user.id };
    }

    const open = await acrossSchools(tx, () => findOpenInvitationByEmail(tx, tenant.id, input.email));
    if (open) {
      if (open.subjectType !== input.subject_type || open.subjectId !== input.subject_id) throw invitationExists();
      const rotated = await rotateInvitationToken(tx, {
        id: open.id,
        tenantId: tenant.id,
        tokenHash,
        expiresAt,
        sentBefore: new Date(Date.now() - RESEND_COOLDOWN_MS),
      });
      if (!rotated) {
        throw new HTTPError({
          status: 429,
          statusText: "RESEND_TOO_SOON",
          message: "This invitation was just sent. Wait a minute before sending it again.",
        });
      }
      return {
        userId: null,
        schools: await invitationSchools(tx, tenant.id),
        origin,
        inviterName: actor.name,
      };
    }

    try {
      await createInvitation(tx, {
        tenantId: tenant.id,
        email: input.email,
        name: input.name,
        role: input.subject_type,
        invitedByUserId: actor.id,
        tokenHash,
        expiresAt,
        subjectType: input.subject_type,
        subjectId: input.subject_id,
        institutionIds: input.institution_ids,
      });
    }
    catch (error) {
      if (isUniqueViolation(error)) throw invitationExists();
      throw error;
    }
    return {
      userId: null,
      schools: await invitationSchools(tx, tenant.id),
      origin,
      inviterName: actor.name,
    };
  });

  if (result.userId === null) {
    const { schools, inviterName, origin } = result;
    sendAuthMails(event, tenant.id, [
      invitationMail(
        {
          invitation: { email: input.email, name: input.name, institutionIds: input.institution_ids },
          token,
        },
        {
          tenantName: tenant.name,
          schools,
          inviterName,
          origin,
        },
      ),
    ]);
  }

  return {
    data: { user_id: result.userId },
  };
});
