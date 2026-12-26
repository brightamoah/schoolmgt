import type { InstitutionResponse } from "@athena/contracts";
import { idParamsSchema, institutionResponseSchema, tenantScopeSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { findInstitution } from "../../../../../queries/tenant/institutions";
import { getDatabase } from "../../../../../utils/db";
import { institutionNotFound, toInstitutionDto } from "../../../../../utils/institutions";

defineRouteMeta({
  openAPI: {
    tags: ["institutions"],
    summary: "Get an institution",
    description: "One institution of the tenant with its campuses (main campus first).",
    operationId: "getInstitution",
    responses: {
      200: { description: "Institution" },
      404: { description: "INSTITUTION_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event): Promise<InstitutionResponse> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const { tenant_id: tenantId } = await getValidatedQuery(event, tenantScopeSchema.parse);

  const institution = await withTenant(getDatabase(event), tenantId, tx =>
    findInstitution(tx, tenantId, id));

  if (!institution) throw institutionNotFound();
  return institutionResponseSchema.parse({
    data: toInstitutionDto(institution),
  });
});
