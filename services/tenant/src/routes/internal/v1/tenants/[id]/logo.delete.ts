import type { LogoRefResponse } from "@athena/contracts";
import { tenantSettingsParamsSchema } from "@athena/contracts";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { replaceTenantLogo } from "../../../../../queries/tenant/tenants";
import { getDatabase } from "../../../../../utils/db";
import { getFiles, logoObjectKey } from "../../../../../utils/logo";
import { tenantNotFound } from "../../../../../utils/tenantSettings";

defineRouteMeta({
  openAPI: {
    tags: ["tenants"],
    summary: "Remove the institution logo",
    description: "Clears the reference and deletes the stored file.",
    operationId: "deleteTenantLogo",
    responses: {
      200: { description: "Logo removed" },
      404: { description: "TENANT_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event): Promise<LogoRefResponse> => {
  const { id } = await getValidatedRouterParams(event, tenantSettingsParamsSchema.parse);
  const files = getFiles(event);

  const previous = await replaceTenantLogo(getDatabase(event), id, null);
  if (!previous) throw tenantNotFound();

  const key = logoObjectKey(previous.logoUrl, id);
  if (key) await files.delete(key);

  return {
    data: { logo_ref: null },
  };
});
