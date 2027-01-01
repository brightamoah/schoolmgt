import type { StandInPage } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { staffRoles } from "@athena/contracts";
import { listActiveStaff } from "../queries/identity/memberships";
import { findStandIn } from "../queries/workflow/requests";

/** Who stands in for somebody, and the colleagues they can choose from. */
export async function loadStandIn(db: DbClient, tenantId: string, userId: string): Promise<StandInPage> {
  const row = await findStandIn(db, tenantId, userId);
  const staff = await listActiveStaff(db, tenantId, staffRoles);
  return {
    current: row && {
      user_id: row.standInUserId,
      name: row.standIn.name,
      starts_on: row.startsOn,
      ends_on: row.endsOn,
    },
    people: staff.filter(person => person.id !== userId).map(({ id, name }) => ({ id, name })),
  };
}
