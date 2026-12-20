import { tenantResolveQuerySchema } from "@athena/contracts";
import { createError, defineEventHandler, getValidatedQuery } from "h3";
import { defineRouteMeta } from "nitropack/runtime";
import { findTenantByHost, findTenantBySlug } from "../../../../queries/tenant/tenants";
import { getDatabase } from "../../../../utils/db";

function normalizeHost(value: string): string {
  return value.trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
}

defineRouteMeta({
  openAPI: {
    tags: ["tenants"],
    summary: "Resolve a tenant from a host",
    description: "Maps a verified request host (custom domain or subdomain) to an open tenant.",
    operationId: "resolveTenantByHost",
    responses: {
      200: { description: "Tenant found" },
      404: { description: "No tenant is mapped to this host" },
    },
  },
});

export default defineEventHandler(async (event) => {
  const { host } = await getValidatedQuery(event, tenantResolveQuerySchema.parse);
  const normalizedHost = normalizeHost(host);
  const db = getDatabase(event);

  let tenant = await findTenantByHost(db, normalizedHost);

  // Local development convenience only: <slug>.localhost maps to <slug>.
  if (!tenant && import.meta.dev && normalizedHost.endsWith(".localhost")) {
    const slug = normalizedHost.slice(0, -".localhost".length);
    tenant = await findTenantBySlug(db, slug, normalizedHost);
  }

  if (!tenant) {
    throw createError({
      statusCode: 404,
      statusMessage: "TENANT_NOT_FOUND",
      message: "No institution is available at this address.",
    });
  }

  return { data: tenant };
});
