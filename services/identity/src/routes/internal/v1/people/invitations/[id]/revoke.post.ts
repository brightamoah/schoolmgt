import { idParamsSchema, invitationRevokeWithSessionRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta, HTTPError } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { findInvitationById, revokeInvitation } from "../../../../../../queries/identity/invitations";
import { requirePermission, requireSessionUser } from "../../../../../../utils/accountSession";
import { getDatabase } from "../../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["people"],
    summary: "Revoke an invitation",
    operationId: "revokeInvitation",
    responses: {
      200: { description: "Invitation revoked" },
      401: { description: "Session is invalid" },
      403: { description: "FORBIDDEN" },
      404: { description: "INVITATION_NOT_FOUND" },
      409: { description: "INVITATION_CLOSED: already accepted or revoked" },
    },
  },
});

export default defineHandler(async (event) => {
  const params = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, invitationRevokeWithSessionRequestSchema.parse);
  const db = getDatabase(event);

  await withTenant(db, input.tenant_id, async (tx) => {
    const { permissions } = await requireSessionUser(tx, input.session_id, input.tenant_id);
    requirePermission(permissions, "people.manage");

    if (!(await findInvitationById(tx, input.tenant_id, params.id))) {
      throw new HTTPError({
        status: 404,
        statusText: "INVITATION_NOT_FOUND",
        message: "This invitation does not exist.",
      });
    }

    if (!(await revokeInvitation(tx, input.tenant_id, params.id))) {
      throw new HTTPError({
        status: 409,
        statusText: "INVITATION_CLOSED",
        message: "This invitation was already accepted or revoked.",
      });
    }
  });

  return { ok: true as const };
});
