import type { InvitationPreview } from "@athena/contracts";
import { invitationPreviewWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { hashOpaqueToken } from "@athena/platform";
import { defineHandler, defineRouteMeta, HTTPError } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { findPendingInvitationByTokenHash } from "../../../../../queries/identity/invitations";
import { listSchoolNames } from "../../../../../queries/identity/schools";
import { findUserByEmail } from "../../../../../queries/identity/users";
import { getDatabase } from "../../../../../utils/db";
import { joinedNames } from "../../../../../utils/schools";
import { requireOpenTenant } from "../../../../../utils/tenantAccess";

defineRouteMeta({
  openAPI: {
    tags: ["people"],
    summary: "Preview an invitation by its emailed token",
    description: "Every unusable token (unknown, expired, accepted or revoked) gets the same 400.",
    operationId: "previewInvitation",
    responses: {
      200: { description: "Invitation details for the accept page" },
      400: { description: "INVITATION_INVALID" },
      404: { description: "TENANT_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, invitationPreviewWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const tenant = await requireOpenTenant(db, input.tenant_id);
  const tokenHash = await hashOpaqueToken(input.token);

  const preview = await withTenant(db, tenant.id, async (tx): Promise<InvitationPreview | null> => {
    const invitation = await findPendingInvitationByTokenHash(tx, tenant.id, tokenHash);
    if (!invitation) return null;

    const user = await findUserByEmail(tx, invitation.email);
    return {
      email: invitation.email,
      name: invitation.name,
      role: invitation.role,
      school_names: joinedNames(invitation.institutionIds, {
        schools: await listSchoolNames(tx, tenant.id),
        tenantName: tenant.name,
      }),
      needs_password: !user?.emailVerifiedAt,
      expires_at: invitation.expiresAt.toISOString(),
    };
  });

  if (!preview) {
    throw new HTTPError({
      status: 400,
      statusText: "INVITATION_INVALID",
      message: "This invitation link is invalid or has expired.",
    });
  }

  return { data: preview };
});
