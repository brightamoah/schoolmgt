import type { DbClient } from "@athena/database";

export async function findTenantById(db: DbClient, tenantId: string) {
  const tenant = await db.query.tenants.findFirst({
    where: { id: tenantId },
    columns: {
      id: true,
      name: true,
      slug: true,
      status: true,
      selfSignupEnabled: true,
      twoFactorPolicy: true,
    },
  });

  return tenant ?? null;
}

/** True when `host` is a verified domain of the tenant. */
export async function isTenantDomain(db: DbClient, tenantId: string, host: string) {
  const domain = await db.query.tenantDomains.findFirst({
    where: {
      tenantId,
      host,
      verifiedAt: { isNotNull: true },
    },
    columns: { id: true },
  });

  return Boolean(domain);
}
