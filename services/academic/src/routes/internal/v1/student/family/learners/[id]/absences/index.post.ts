import { absenceRequestResponseSchema, idParamsSchema, requestAbsenceWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { requestAbsence } from "../../../../../../../../utils/absences";
import { getDatabase } from "../../../../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["family"],
    summary: "Ask the school to excuse an absence",
    operationId: "requestAbsence",
    responses: {
      200: { description: "Success" },
      404: { description: "LEARNER_NOT_FOUND" },
      409: { description: "ABSENCE_OVERLAPS" },
      422: { description: "ABSENCE_TOO_OLD" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, requestAbsenceWithTenantRequestSchema.parse);
  const data = await withTenant(getDatabase(event), input.tenant_id, tx =>
    requestAbsence(tx, input.tenant_id, { userId: input.user_id, learnerId: id }, input, input.today));
  return absenceRequestResponseSchema.parse({ data });
});
