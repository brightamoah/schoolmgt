import type { TenantSummary } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { isTenantOpen } from "@athena/contracts";

/** Resolves a verified domain to an open tenant (trial, active or past due). */
export async function findTenantByHost(db: DbClient, host: string): Promise<TenantSummary | null> {
  const domain = await db.query.tenantDomains.findFirst({
    where: {
      host,
      verifiedAt: { isNotNull: true },
    },
    with: { tenant: true },
  });

  if (!domain?.tenant || !isTenantOpen(domain.tenant.status)) return null;

  return {
    id: domain.tenant.id,
    slug: domain.tenant.slug,
    name: domain.tenant.name,
    host: domain.host,
    self_signup_enabled: domain.tenant.selfSignupEnabled,
  };
}

/** Development only: `<slug>.localhost` without a domain row. */
export async function findTenantBySlug(
  db: DbClient,
  slug: string,
  host: string,
): Promise<TenantSummary | null> {
  const tenant = await db.query.tenants.findFirst({
    where: { slug },
  });

  if (!tenant || !isTenantOpen(tenant.status)) return null;

  return {
    id: tenant.id,
    slug: tenant.slug,
    name: tenant.name,
    host,
    self_signup_enabled: tenant.selfSignupEnabled,
  };
}
