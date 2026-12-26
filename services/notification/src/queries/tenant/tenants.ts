import type { ThemePrimaryColor } from "@athena/contracts";
import type { DbClient } from "@athena/database";

/** The colour the school chose, or the application's own. */
export async function findTenantPrimaryColor(db: DbClient, tenantId: string): Promise<ThemePrimaryColor> {
  const tenant = await db.query.tenants.findFirst({
    where: { id: tenantId },
    columns: { primaryColor: true },
  });
  return tenant?.primaryColor ?? "brand";
}
