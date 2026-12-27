import type { SchoolAddress, SchoolLookup, TenantSummary, ThemeNeutralColor, ThemePrimaryColor, TwoFactorPolicy } from "@athena/contracts";
import type { Database, DbClient } from "@athena/database";
import { isTenantOpen } from "@athena/contracts";
import { tenants } from "@athena/database";
import { eq } from "drizzle-orm";
import { readLogoRef } from "../../utils/logo";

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
    primary_color: domain.tenant.primaryColor,
    neutral_color: domain.tenant.neutralColor,
    logo_ref: readLogoRef(domain.tenant.logoUrl),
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
    primary_color: tenant.primaryColor,
    neutral_color: tenant.neutralColor,
    logo_ref: readLogoRef(tenant.logoUrl),
  };
}

/** An open tenant's name and main address, found by its ID, short name or any verified address. */
export async function findTenantAddress(db: DbClient, lookup: SchoolLookup): Promise<SchoolAddress | null> {
  const tenant = await db.query.tenants.findFirst({
    where: "host" in lookup
      ? {
          domains: {
            host: lookup.host,
            verifiedAt: { isNotNull: true },
          },
        }
      : lookup,
    columns: { name: true, status: true },
    with: {
      domains: {
        where: {
          verifiedAt: { isNotNull: true },
        },
        columns: { host: true },
        orderBy: { isPrimary: "desc", host: "asc" },
        limit: 1,
      },
    },
  });

  const host = tenant?.domains[0]?.host;
  if (!tenant || !host || !isTenantOpen(tenant.status)) return null;
  return { name: tenant.name, host };
}

/** Institution settings with every domain, primary first. */
export async function findTenantSettings(db: DbClient, tenantId: string) {
  const tenant = await db.query.tenants.findFirst({
    where: { id: tenantId },
    with: {
      domains: {
        columns: { host: true, isPrimary: true, verifiedAt: true },
        orderBy: { isPrimary: "desc", host: "asc" },
      },
    },
  });

  return tenant ?? null;
}

type TenantSettingsUpdate = {
  name: string;
  defaultLocale: "en" | "fr" | "es";
  timezone: string;
  selfSignupEnabled: boolean;
  twoFactorPolicy: TwoFactorPolicy;
  primaryColor: ThemePrimaryColor;
  neutralColor: ThemeNeutralColor;
};

export async function updateTenantSettings(db: DbClient, tenantId: string, input: TenantSettingsUpdate) {
  const [tenant] = await db
    .update(tenants)
    .set(input)
    .where(eq(tenants.id, tenantId))
    .returning({ id: tenants.id });

  return tenant ?? null;
}

export async function findTenantLogo(db: DbClient, tenantId: string): Promise<string | null> {
  const tenant = await db.query.tenants.findFirst({
    where: { id: tenantId },
    columns: { logoUrl: true },
  });

  return tenant?.logoUrl ?? null;
}

/** Points the tenant at a new logo and returns the previous one, or null for an unknown tenant. */
export async function replaceTenantLogo(db: Database, tenantId: string, logoUrl: string | null) {
  return db.transaction(async (tx) => {
    if (!(await lockTenant(tx, tenantId))) return null;
    const previous = await findTenantLogo(tx, tenantId);
    await tx.update(tenants).set({ logoUrl }).where(eq(tenants.id, tenantId));
    return { logoUrl: previous };
  });
}

/**
 * Locks the tenant row for the rest of the transaction so institution writes for one tenant are
 * serialized (for example two concurrent deactivations cannot both pass the "last active" check).
 * Returns `null` when the tenant does not exist.
 */
export async function lockTenant(db: DbClient, tenantId: string) {
  const [tenant] = await db
    .select({ id: tenants.id, status: tenants.status })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .for("update");

  return tenant ?? null;
}
