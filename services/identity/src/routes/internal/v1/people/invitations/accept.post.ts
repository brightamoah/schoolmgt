import { acceptInvitationWithTenantRequestSchema } from "@athena/contracts";
import { setUserContext, withTenant } from "@athena/database";

import { uuidv7 } from "@athena/domain-kit";
import { hashOpaqueToken, hashPassword } from "@athena/platform";
import { defineHandler, defineRouteMeta, HTTPError } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { consumeInvitation, setInvitationAcceptedBy } from "../../../../../queries/identity/invitations";
import { upsertInvitedMembership } from "../../../../../queries/identity/memberships";
import { addFamilySchools } from "../../../../../queries/identity/schools";
import { revokeAllUserSessions } from "../../../../../queries/identity/sessions";
import { invalidateAllUserAuthTokens } from "../../../../../queries/identity/tokens";
import {
  activateInvitedUser,
  createVerifiedUser,
  findUserByEmail,
  markEmailVerified,
  updatePasswordHash,
} from "../../../../../queries/identity/users";
import { getDatabase } from "../../../../../utils/db";
import { requireOpenTenant } from "../../../../../utils/tenantAccess";

defineRouteMeta({
  openAPI: {
    tags: ["people"],
    summary: "Accept an invitation",
    description:
      "Consumes the invitation atomically and activates the membership. A new or unverified "
      + "account must choose a password; a verified account keeps its password and signs in.",
    operationId: "acceptInvitation",
    responses: {
      200: { description: "Invitation accepted" },
      400: { description: "INVITATION_INVALID or PASSWORD_REQUIRED" },
      404: { description: "TENANT_NOT_FOUND" },
    },
  },
});

function invitationInvalid() {
  return new HTTPError({
    status: 400,
    statusText: "INVITATION_INVALID",
    message: "This invitation link is invalid or has expired.",
  });
}

function passwordRequired() {
  return new HTTPError({
    status: 400,
    statusText: "PASSWORD_REQUIRED",
    message: "Choose a password to finish setting up your account.",
  });
}

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, acceptInvitationWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const tenant = await requireOpenTenant(db, input.tenant_id);
  const tokenHash = await hashOpaqueToken(input.token);
  // Hash before branching so the cost does not depend on whether the account exists.
  const passwordHash = input.password
    ? await hashPassword(input.password)
    : null;

  // Every throw below rolls the whole transaction back, including the consumed invitation, so a
  // missing password leaves the invitation usable.
  const accepted = await withTenant(db, tenant.id, async (tx) => {
    const invitation = await consumeInvitation(tx, tenant.id, tokenHash);
    if (!invitation) throw invitationInvalid();

    let user = await findUserByEmail(tx, invitation.email);

    if (!user) {
      if (!passwordHash) throw passwordRequired();
      const created = await createVerifiedUser(tx, {
        id: uuidv7(),
        email: invitation.email,
        name: input.name ?? invitation.name,
        passwordHash,
      });
      if (!created) throw new Error("User insert returned no row.");
      user = created;
    }
    else if (!user.emailVerifiedAt) {
      if (!passwordHash) throw passwordRequired();
      // The token proves inbox ownership: replace whatever password an unverified signup chose
      // (pre-hijacking) and act on the user's rows in every tenant.
      await setUserContext(tx, user.id);
      await updatePasswordHash(tx, user.id, passwordHash);
      await markEmailVerified(tx, user.id);
      await activateInvitedUser(tx, user.id);
      await invalidateAllUserAuthTokens(tx, user.id);
      await revokeAllUserSessions(tx, user.id);
    }
    // A verified account keeps its password; the invitee signs in with it.

    const membership = await upsertInvitedMembership(tx, {
      id: uuidv7(),
      tenantId: tenant.id,
      userId: user.id,
      role: invitation.role,
      institutionIds: invitation.institutionIds,
    });
    // Access was disabled after the invitation was sent: never revive it through an old link.
    if (!membership) throw invitationInvalid();

    // Somebody who already belonged here keeps their membership; a family still gets the learner's school.
    if (invitation.subjectId) await addFamilySchools(tx, tenant.id, [user.id], invitation.institutionIds);
    await setInvitationAcceptedBy(tx, invitation.id, user.id);
    return {
      email: user.email,
      user_id: user.id,
      subject: invitation.subjectType && invitation.subjectId
        ? { type: invitation.subjectType, id: invitation.subjectId }
        : null,
    };
  });

  return { ok: true as const, ...accepted };
});
