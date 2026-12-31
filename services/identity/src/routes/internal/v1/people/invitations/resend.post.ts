import type { InvitationRefusal } from "@athena/contracts";
import {
  canAssignRole,
  permissionsForRole,
  resendInvitationsResponseSchema,
  resendInvitationsWithSessionRequestSchema,
} from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { listInvitationsById, rotateInvitationTokens } from "../../../../../queries/identity/invitations";
import { findRoleOverride } from "../../../../../queries/identity/roles";
import { requirePermission, requireSessionUser } from "../../../../../utils/accountSession";
import { createInvitationToken, INVITATION_TTL_MS } from "../../../../../utils/authTokens";
import { getDatabase } from "../../../../../utils/db";
import { invitationMail, invitationSchools, RESEND_COOLDOWN_MS, resendRefusal } from "../../../../../utils/invitations";
import { sendAuthMails } from "../../../../../utils/notify";
import { requireOpenTenant, requireTenantOrigin } from "../../../../../utils/tenantAccess";

defineRouteMeta({
  openAPI: {
    tags: ["people"],
    summary: "Resend several invitations",
    description:
      "Gives each a new link for 7 days and queues the emails. Those that cannot be sent again are listed with a "
      + "reason and do not stop the others; unknown ids are left out.",
    operationId: "resendInvitations",
    responses: {
      200: { description: "Which were sent again, and which were not" },
      400: { description: "APP_URL_INVALID" },
      401: { description: "Session is invalid" },
      403: { description: "FORBIDDEN" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, resendInvitationsWithSessionRequestSchema.parse);
  const db = getDatabase(event);
  const tenant = await requireOpenTenant(db, input.tenant_id);

  const { renewed, refused, schools, origin } = await withTenant(db, tenant.id, async (tx) => {
    const { membership, permissions, schools } = await requireSessionUser(tx, input.session_id, tenant.id);
    requirePermission(permissions, "people.manage");
    const origin = await requireTenantOrigin(tx, tenant.id, input.app_url);
    const found = await listInvitationsById(tx, tenant.id, input.ids);

    const assignable = new Map<string, boolean>();
    for (const role of new Set(found.map(item => item.role))) {
      const override = await findRoleOverride(tx, tenant.id, role);
      assignable.set(role, canAssignRole(
        { role: membership.role, permissions },
        null,
        {
          role,
          permissions: permissionsForRole(role, override),
        },
      ));
    }

    const now = new Date();
    const refused: { name: string; code: InvitationRefusal }[] = [];
    const allowed = found.filter((item) => {
      const code = resendRefusal(item, { schools, mayAssign: assignable.get(item.role) ?? false, now });
      if (code) refused.push({ name: item.name, code });
      return code === null;
    });
    const tokens = new Map(await Promise.all(allowed.map(async item => [item.id, await createInvitationToken()] as const)));
    const rows = new Map((await rotateInvitationTokens(tx, {
      tenantId: tenant.id,
      tokenHashes: new Map([...tokens].map(([id, { tokenHash }]) => [id, tokenHash])),
      expiresAt: new Date(now.getTime() + INVITATION_TTL_MS),
      sentBefore: new Date(now.getTime() - RESEND_COOLDOWN_MS),
    })).map(row => [row.id, row]));

    return {
      renewed: allowed.flatMap((item) => {
        const invitation = rows.get(item.id);
        // Somebody else sent it at the same moment.
        if (!invitation) {
          refused.push({ name: item.name, code: "RESEND_TOO_SOON" });
          return [];
        }
        return [
          {
            invitation,
            token: tokens.get(item.id)!.token,
            inviterName: item.invitedBy?.name ?? null,
          },
        ];
      }),
      refused,
      schools: await invitationSchools(tx, tenant.id),
      origin,
    };
  });

  sendAuthMails(event, tenant.id, renewed.map(({ inviterName, ...item }) => invitationMail(item, {
    tenantName: tenant.name,
    schools,
    inviterName,
    origin,
  })));

  return resendInvitationsResponseSchema.parse({
    data: {
      resent: renewed.map(({ invitation }) => ({ id: invitation.id, name: invitation.name })),
      refused,
    },
  });
});
