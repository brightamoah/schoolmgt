import type { DbClient } from "@athena/database";
import type { MembershipAccess } from "./access";
import { twoFactorRequired } from "@athena/contracts";
import { setUserContext } from "@athena/database";
import { findTwoFactor } from "../queries/identity/twoFactor";
import { findTenantById } from "../queries/tenant/tenants";
import { toRoleActor } from "./access";

/** Whether the school's rule asks this member to use two-step sign-in. */
export async function memberNeedsTwoFactor(tx: DbClient, tenantId: string, membership: MembershipAccess) {
  const tenant = await findTenantById(tx, tenantId);
  return twoFactorRequired(tenant?.twoFactorPolicy ?? "optional", toRoleActor(membership));
}

/** The same, for someone who has not set it up yet. Call it only for a signed-in person. */
export async function twoFactorSetupRequired(
  tx: Parameters<typeof setUserContext>[0],
  tenantId: string,
  userId: string,
  membership: MembershipAccess,
) {
  if (!await memberNeedsTwoFactor(tx, tenantId, membership)) return false;
  await setUserContext(tx, userId);
  return !(await findTwoFactor(tx, userId))?.confirmedAt;
}
