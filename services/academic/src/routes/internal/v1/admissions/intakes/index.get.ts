import { intakeListResponseSchema, intakeListWithTenantQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { loadIntakes } from "../../../../../utils/admissions";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["admissions"],
    summary: "Intakes of a school",
    operationId: "listIntakes",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, intakeListWithTenantQuerySchema.parse);
  const db = getDatabase(event);
  const data = await withTenant(db, query.tenant_id, tx => loadIntakes(tx, query.tenant_id, query.institution_id));
  return intakeListResponseSchema.parse({ data });
});
