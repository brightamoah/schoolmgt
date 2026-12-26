import { institutionScopeSchema, schoolDayResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { getDatabase } from "../../../../utils/db";
import { loadSchoolDay } from "../../../../utils/schedule";

defineRouteMeta({
  openAPI: {
    tags: ["schedule"],
    summary: "The school day and teaching days",
    operationId: "getSchoolDay",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, institutionScopeSchema.parse);
  const data = await withTenant(getDatabase(event), query.tenant_id, tx =>
    loadSchoolDay(tx, query.tenant_id, query.institution_id));
  return schoolDayResponseSchema.parse({ data });
});
