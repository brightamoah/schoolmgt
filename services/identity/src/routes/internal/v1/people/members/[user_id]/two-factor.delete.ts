import { accountSessionQuerySchema, memberParamsSchema, okResponseSchema } from "@athena/contracts";
import { setUserContext, withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta, HTTPError } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { findMember, hasOtherTenants } from "../../../../../../queries/identity/memberships";
import { isPlatformAdmin } from "../../../../../../queries/identity/platformAdmins";
import { revokeUserTenantSessions } from "../../../../../../queries/identity/sessions";
import { deleteTwoFactor } from "../../../../../../queries/identity/twoFactor";
import { memberPermissions } from "../../../../../../utils/access";
import { requirePermission, requireSessionUser } from "../../../../../../utils/accountSession";
import { getDatabase } from "../../../../../../utils/db";
import { memberDenied, memberNotFound } from "../../../../../../utils/memberErrors";
import { memberChangeDenial } from "../../../../../../utils/people";
import { twoFactorErrors } from "../../../../../../utils/twoFactor";

defineRouteMeta({
  openAPI: {
    tags: ["people"],
    summary: "Turn off two-step sign-in for someone who lost their phone",
    operationId: "resetMemberTwoFactor",
    responses: {
      200: { description: "Success" },
      403: { description: "FORBIDDEN or ROLE_NOT_ALLOWED" },
      404: { description: "MEMBER_NOT_FOUND" },
      409: { description: "SELF_CHANGE, MEMBER_PENDING, TWO_FACTOR_OFF or MEMBER_SHARED" },
    },
  },
});

export default defineHandler(async (event) => {
  const params = await getValidatedRouterParams(event, memberParamsSchema.parse);
  const query = await getValidatedQuery(event, accountSessionQuerySchema.parse);

  await withTenant(getDatabase(event), query.tenant_id, async (tx) => {
    const { user, membership, permissions } = await requireSessionUser(tx, query.session_id, query.tenant_id);
    requirePermission(permissions, "people.manage");

    const target = await findMember(tx, query.tenant_id, params.user_id);
    const current = target?.memberships[0];
    if (!target || !current) throw memberNotFound();
    const denial = memberChangeDenial({
      actorUserId: user.id,
      actor: { role: membership.role, permissions },
      targetUserId: target.id,
      currentRole: current.role,
      currentPermissions: memberPermissions(current),
      currentStatus: current.status,
    });
    if (denial) throw memberDenied(denial);

    // Two-step sign-in guards the account that can reach every school; no school may switch it off.
    if (await isPlatformAdmin(tx, target.id)) throw memberDenied("ROLE_NOT_ALLOWED");

    // The setting is account-wide: one institution must not weaken access to another.
    await setUserContext(tx, target.id);
    if (await hasOtherTenants(tx, target.id, query.tenant_id)) {
      throw new HTTPError({
        status: 409,
        statusText: "MEMBER_SHARED",
        message: "This account also belongs to another institution, so it cannot be reset here.",
      });
    }
    if (!await deleteTwoFactor(tx, target.id)) throw twoFactorErrors.notOn();
    await revokeUserTenantSessions(tx, target.id, query.tenant_id);
  });
  return okResponseSchema.parse({ ok: true });
});
