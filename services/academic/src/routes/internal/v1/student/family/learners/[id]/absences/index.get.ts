import { familyAbsenceListResponseSchema, familyAbsenceScopeSchema, idParamsSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { loadFamilyAbsences } from "../../../../../../../../utils/absences";
import { getDatabase } from "../../../../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["family"],
    summary: "Absence requests of one learner, for a guardian",
    operationId: "listFamilyAbsences",
    responses: {
      200: { description: "Success" },
      404: { description: "LEARNER_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const query = await getValidatedQuery(event, familyAbsenceScopeSchema.parse);
  const data = await withTenant(getDatabase(event), query.tenant_id, tx =>
    loadFamilyAbsences(tx, query.tenant_id, { userId: query.user_id, learnerId: id }));
  return familyAbsenceListResponseSchema.parse({ data });
});
