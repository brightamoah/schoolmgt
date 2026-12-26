import { feeStructureListResponseSchema, feeStructureListWithTenantQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { loadFeeStructures } from "../../../../../utils/billing";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["billing"],
    summary: "Fee structures of a school",
    operationId: "listFees",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, feeStructureListWithTenantQuerySchema.parse);
  const db = getDatabase(event);
  const data = await withTenant(db, query.tenant_id, tx =>
    loadFeeStructures(tx, query.tenant_id, query.institution_id, query.academic_year_id));
  return feeStructureListResponseSchema.parse({ data });
});
