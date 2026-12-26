import type { TenantSettings } from "@athena/contracts";
import { tenantSettingsParamsSchema } from "@athena/contracts";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { getDatabase } from "../../../../../utils/db";
import { loadTenantSettings } from "../../../../../utils/tenantSettings";

defineRouteMeta({
  openAPI: {
    tags: ["tenants"],
    summary: "Institution settings",
    description: "Called by the portal for tenant administrators only.",
    operationId: "getTenantSettings",
    responses: {
      200: { description: "Settings" },
      404: { description: "Tenant not found" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: TenantSettings }> => {
  const { id } = await getValidatedRouterParams(event, tenantSettingsParamsSchema.parse);
  return { data: await loadTenantSettings(getDatabase(event), id) };
});
