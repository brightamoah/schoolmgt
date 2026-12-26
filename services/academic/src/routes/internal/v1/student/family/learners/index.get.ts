import { familyLearnerListResponseSchema, familyScopeSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { getDatabase } from "../../../../../../utils/db";
import { loadFamilyLearners } from "../../../../../../utils/family";

defineRouteMeta({
  openAPI: {
    tags: ["family"],
    summary: "Learners an account may see",
    operationId: "listFamilyLearners",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, familyScopeSchema.parse);
  const data = await withTenant(getDatabase(event), query.tenant_id, tx =>
    loadFamilyLearners(tx, query.tenant_id, query.user_id));
  return familyLearnerListResponseSchema.parse({ data });
});
