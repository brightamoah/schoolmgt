import type { PlatformSchoolChangedResponse } from "@athena/contracts";
import { createSchoolWithSessionRequestSchema, schoolHost } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { uuidv7 } from "@athena/domain-kit";
import { defineHandler, defineRouteMeta, HTTPError } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { createInvitation } from "../../../../../queries/identity/invitations";
import { addSchoolAddress, createSchool, findSchool } from "../../../../../queries/tenant/schools";
import { recordAudit } from "../../../../../utils/audit";
import { createInvitationToken, INVITATION_TTL_MS } from "../../../../../utils/authTokens";
import { getDatabase } from "../../../../../utils/db";
import {
  requirePlatformAdmin,
  requireSchoolHostSuffix,
  schoolOrigin,
  sendSchoolInvitation,
  toSchoolDetails,
} from "../../../../../utils/platform";

defineRouteMeta({
  openAPI: {
    tags: ["platform"],
    summary: "Create a school",
    description:
      "Creates the school, its address and an invitation for its first administrator in one "
      + "transaction, then emails the invitation.",
    operationId: "createSchool",
    responses: {
      200: { description: "Created; `invitation_sent` says whether the email left" },
      403: { description: "FORBIDDEN or PLATFORM_TWO_FACTOR_REQUIRED" },
      409: { description: "SCHOOL_SLUG_TAKEN or SCHOOL_ADDRESS_TAKEN" },
      503: { description: "SCHOOL_ADDRESS_NOT_SET" },
    },
  },
});

export default defineHandler(async (event): Promise<PlatformSchoolChangedResponse> => {
  const input = await readValidatedBody(event, createSchoolWithSessionRequestSchema.parse);
  const db = getDatabase(event);
  const actor = await withTenant(db, input.tenant_id, tx =>
    requirePlatformAdmin(tx, input.session_id, input.tenant_id));

  const host = schoolHost(input.slug, requireSchoolHostSuffix());
  const schoolId = uuidv7();
  const { token, tokenHash } = await createInvitationToken();

  // Under the new school's own context: its invitation and audit event belong to it.
  const details = await withTenant(db, schoolId, async (tx) => {
    const created = await createSchool(tx, {
      id: schoolId,
      name: input.name,
      slug: input.slug,
      timezone: input.timezone,
      defaultLocale: input.default_locale,
    });
    if (!created) {
      throw new HTTPError({
        status: 409,
        statusText: "SCHOOL_SLUG_TAKEN",
        message: "Another school already uses this short name.",
        data: {
          params: { slug: input.slug },
        },
      });
    }
    if (!await addSchoolAddress(tx, schoolId, host)) {
      throw new HTTPError({
        status: 409,
        statusText: "SCHOOL_ADDRESS_TAKEN",
        message: "Another school already uses this address.",
        data: {
          params: { host },
        },
      });
    }

    await createInvitation(tx, {
      tenantId: schoolId,
      email: input.admin_email,
      name: input.admin_name,
      role: "tenant_admin",
      invitedByUserId: actor.id,
      tokenHash,
      expiresAt: new Date(Date.now() + INVITATION_TTL_MS),
    });
    await recordAudit(event, tx, {
      tenantId: schoolId,
      action: "platform_schools_post",
      actor,
      subjectId: schoolId,
      subjectLabel: input.name,
    });

    const school = await findSchool(tx, schoolId);
    if (!school) throw new Error("School insert returned no row.");
    return toSchoolDetails(tx, school);
  });

  // After the commit: the notification service has to find the school.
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
