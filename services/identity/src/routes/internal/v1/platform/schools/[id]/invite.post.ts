import type { PlatformSchoolChangedResponse } from "@athena/contracts";
import { idParamsSchema, inviteSchoolAdminWithSessionRequestSchema, isTenantOpen } from "@athena/contracts";
import { setConsoleContext, withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta, HTTPError } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { createInvitation, revokeOpenAdminInvitations } from "../../../../../../queries/identity/invitations";
import { hasActiveTenantAdmin } from "../../../../../../queries/identity/memberships";
import { findSchool, lockSchool } from "../../../../../../queries/tenant/schools";
import { recordAudit } from "../../../../../../utils/audit";
import { createInvitationToken, INVITATION_TTL_MS } from "../../../../../../utils/authTokens";
import { recordConsoleEvent, requireOperator } from "../../../../../../utils/console";
import { getDatabase } from "../../../../../../utils/db";
import { isUniqueViolation } from "../../../../../../utils/people";
import {
  schoolNotFound,
  schoolOrigin,
  sendSchoolInvitation,
  toSchoolDetails,
} from "../../../../../../utils/platform";

defineRouteMeta({
  openAPI: {
    tags: ["platform"],
    summary: "Send the first administrator a new invitation",
    description:
      "Replaces the open administrator invitation, so an earlier link stops working and a mistyped "
      + "address can be corrected. Refused once the school has an administrator.",
    operationId: "inviteSchoolAdmin",
    responses: {
      200: { description: "Invited; `invitation_sent` says whether the email left" },
      401: { description: "CONSOLE_SESSION_INVALID" },
      404: { description: "SCHOOL_NOT_FOUND" },
      409: { description: "SCHOOL_HAS_ADMIN, SCHOOL_CLOSED or INVITATION_EXISTS" },
    },
  },
});

export default defineHandler(async (event): Promise<PlatformSchoolChangedResponse> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, inviteSchoolAdminWithSessionRequestSchema.parse);
  const db = getDatabase(event);
  const actor = await requireOperator(db, input.session_id);
  const { token, tokenHash } = await createInvitationToken();

  const { details, host } = await withTenant(db, id, async (tx) => {
    // Two requests at once must not leave two working links.
    await lockSchool(tx, id);
    const school = await findSchool(tx, id);
    if (!school) throw schoolNotFound();
    const host = school.domains[0]?.host;
    if (!host || !isTenantOpen(school.status)) {
      throw new HTTPError({
        status: 409,
        statusText: "SCHOOL_CLOSED",
        message: "This school is not open, so nobody can join it.",
      });
    }
    // From here on its own administrators decide who joins.
    if (await hasActiveTenantAdmin(tx, id)) {
      throw new HTTPError({
        status: 409,
        statusText: "SCHOOL_HAS_ADMIN",
        message: "This school already has an administrator, who can invite others.",
      });
    }

    await revokeOpenAdminInvitations(tx, id);
    try {
      await createInvitation(tx, {
        tenantId: id,
        email: input.admin_email,
        name: input.admin_name,
        role: "tenant_admin",
        invitedByUserId: null,
        tokenHash,
        expiresAt: new Date(Date.now() + INVITATION_TTL_MS),
      });
    }
    catch (error) {
      if (!isUniqueViolation(error)) throw error;
      // Somebody else in the school invited this address with another role.
      throw new HTTPError({
        status: 409,
        statusText: "INVITATION_EXISTS",
        message: "This person already has an open invitation.",
      });
    }
    await recordAudit(event, tx, {
      tenantId: id,
      action: "platform_schools_invite_post",
      actor,
      subjectId: id,
      subjectLabel: input.admin_email,
    });
    await setConsoleContext(tx);
    await recordConsoleEvent(event, tx, "school_invited", actor, `${school.name}: ${input.admin_email}`);
    return { details: await toSchoolDetails(tx, school), host };
  });

  const sent = await sendSchoolInvitation(event, {
    school: details,
    origin: schoolOrigin(host, input.app_url),
    token,
    name: input.admin_name,
    email: input.admin_email,
    inviterName: actor.name,
  });
  return { data: details, invitation_sent: sent };
});
