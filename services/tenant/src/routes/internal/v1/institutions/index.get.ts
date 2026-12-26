import type { InstitutionListResponse } from "@athena/contracts";
import { institutionListResponseSchema, tenantScopeSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { listInstitutions } from "../../../../queries/tenant/institutions";
import { getDatabase } from "../../../../utils/db";
import { toInstitutionDto } from "../../../../utils/institutions";

defineRouteMeta({
  openAPI: {
    tags: ["institutions"],
    summary: "List institutions",
    description: "Every institution of the tenant by name, each with its campuses (main campus first).",
    operationId: "listInstitutions",
    responses: {
      200: { description: "Institutions" },
    },
  },
});

export default defineHandler(async (event): Promise<InstitutionListResponse> => {
  const { tenant_id: tenantId } = await getValidatedQuery(event, tenantScopeSchema.parse);
  const rows = await withTenant(getDatabase(event), tenantId, tx => listInstitutions(tx, tenantId));
  return institutionListResponseSchema.parse({
    data: rows.map(toInstitutionDto),
  });
});
