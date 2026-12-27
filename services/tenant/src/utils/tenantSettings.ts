import type { TenantSettings } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { HTTPError } from "nitro";
import { findTenantSettings } from "../queries/tenant/tenants";

export function tenantNotFound() {
  return new HTTPError({
    status: 404,
    statusText: "TENANT_NOT_FOUND",
    message: "This institution is not available.",
  });
}

export async function loadTenantSettings(db: DbClient, tenantId: string): Promise<TenantSettings> {
  const tenant = await findTenantSettings(db, tenantId);
  if (!tenant || tenant.status === "deleted") throw tenantNotFound();

  return {
    id: tenant.id,
    slug: tenant.slug,
    name: tenant.name,
    status: tenant.status,
    default_locale: tenant.defaultLocale,
    timezone: tenant.timezone,
    self_signup_enabled: tenant.selfSignupEnabled,
    two_factor_policy: tenant.twoFactorPolicy,
    primary_color: tenant.primaryColor,
    neutral_color: tenant.neutralColor,
    created_at: tenant.createdAt.toISOString(),
    domains: tenant.domains.map(domain => ({
      host: domain.host,
      is_primary: domain.isPrimary,
      verified: domain.verifiedAt !== null,
    })),
  };
}
