import { idParamsSchema, institutionScopeSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { removeFeeStructure } from "../../../../../../utils/billing";
import { getDatabase } from "../../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["billing"],
    summary: "Delete fees that were never invoiced",
    operationId: "deleteFees",
    responses: {
      200: { description: "Success" },
      404: { description: "FEES_NOT_FOUND" },
      409: { description: "FEES_INVOICED" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const query = await getValidatedQuery(event, institutionScopeSchema.parse);
  const db = getDatabase(event);
  await withTenant(db, query.tenant_id, tx => removeFeeStructure(tx, query.tenant_id, id, query.institution_id));
  return { ok: true as const };
});
