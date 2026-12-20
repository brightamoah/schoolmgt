import type { DbClient } from "@athena/database";
import { isTenantOpen } from "@athena/contracts";
import { createError } from "h3";
import { findTenantById, isTenantDomain } from "../queries/tenant/tenants";

/** Loads the tenant and rejects tenants that are suspended, offboarding or deleted. */
export async function requireOpenTenant(db: DbClient, tenantId: string) {
  const tenant = await findTenantById(db, tenantId);

  if (!tenant || !isTenantOpen(tenant.status)) {
    throw createError({
      statusCode: 404,
      statusMessage: "TENANT_NOT_FOUND",
      message: "This institution is not available.",
    });
  }

  return tenant;
}

/**
 * Returns the origin to put in emailed links after checking that its host is a verified domain of
 * the tenant. This stops link poisoning even if a caller forwards an attacker-chosen host.
 */
export async function requireTenantOrigin(
  db: DbClient,
  tenantId: string,
  appUrl: string,
): Promise<string> {
  const url = new URL(appUrl);
  const secure = url.protocol === "https:" || import.meta.dev;

  if (!secure || !(await isTenantDomain(db, tenantId, url.hostname.toLowerCase()))) {
    throw createError({
      statusCode: 400,
      statusMessage: "APP_URL_INVALID",
      message: "The link host does not belong to this institution.",
    });
  }

  return url.origin;
}
