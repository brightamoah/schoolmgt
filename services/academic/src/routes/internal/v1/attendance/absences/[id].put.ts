import { decideAbsenceWithTenantRequestSchema, decidedAbsenceResponseSchema, idParamsSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { decideAbsence } from "../../../../../utils/absences";
import { actorFrom } from "../../../../../utils/attendance";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["attendance"],
    summary: "Approve or decline an absence request",
    operationId: "decideAbsenceRequest",
    responses: {
      200: { description: "Success" },
      404: { description: "ABSENCE_NOT_FOUND" },
      409: { description: "ABSENCE_DECIDED" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, decideAbsenceWithTenantRequestSchema.parse);
  const result = await withTenant(getDatabase(event), input.tenant_id, tx =>
    decideAbsence(
      tx,
      input.tenant_id,
      id,
      { institutionId: input.institution_id, status: input.decision, note: input.note },
      actorFrom(input),
    ));
  return decidedAbsenceResponseSchema.parse(result);
});
