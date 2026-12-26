import { applicationResponseSchema, idParamsSchema, institutionScopeSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { loadApplication } from "../../../../../../utils/admissions";
import { getDatabase } from "../../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["admissions"],
    summary: "One application with its history",
    operationId: "getApplication",
    responses: {
      200: { description: "Success" },
      404: { description: "APPLICATION_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const query = await getValidatedQuery(event, institutionScopeSchema.parse);
  const db = getDatabase(event);
  const data = await withTenant(db, query.tenant_id, tx =>
    loadApplication(tx, query.tenant_id, id, query.institution_id));
  return applicationResponseSchema.parse({ data });
});
