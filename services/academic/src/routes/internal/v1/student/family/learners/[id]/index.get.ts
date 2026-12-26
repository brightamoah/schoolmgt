import { familyOverviewResponseSchema, familyOverviewWithTenantQuerySchema, idParamsSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { getDatabase } from "../../../../../../../utils/db";
import { loadFamilyOverview } from "../../../../../../../utils/family";

defineRouteMeta({
  openAPI: {
    tags: ["family"],
    summary: "Published results, attendance and fees of one learner",
    operationId: "getFamilyOverview",
    responses: {
      200: { description: "Success" },
      404: { description: "LEARNER_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const query = await getValidatedQuery(event, familyOverviewWithTenantQuerySchema.parse);
  const data = await withTenant(getDatabase(event), query.tenant_id, tx => loadFamilyOverview(tx, id, query));
  return familyOverviewResponseSchema.parse({ data });
});
