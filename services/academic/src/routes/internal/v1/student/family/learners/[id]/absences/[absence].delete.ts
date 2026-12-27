import { familyAbsenceParamsSchema, familyAbsenceScopeSchema, okResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { withdrawAbsence } from "../../../../../../../../utils/absences";
import { getDatabase } from "../../../../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["family"],
    summary: "Withdraw an absence request",
    operationId: "withdrawAbsence",
    responses: {
      200: { description: "Success" },
      404: { description: "LEARNER_NOT_FOUND or ABSENCE_NOT_FOUND" },
      409: { description: "ABSENCE_DECIDED" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id, absence } = await getValidatedRouterParams(event, familyAbsenceParamsSchema.parse);
  const query = await getValidatedQuery(event, familyAbsenceScopeSchema.parse);
  await withTenant(getDatabase(event), query.tenant_id, tx =>
    withdrawAbsence(tx, query.tenant_id, { userId: query.user_id, learnerId: id }, absence));
  return okResponseSchema.parse({ ok: true });
});
