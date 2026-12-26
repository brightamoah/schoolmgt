import {
  academicPeriodParamsSchema,
  okResponseSchema,
} from "@athena/contracts";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "academics.manage");
  const { id, period_id: periodId } = await getValidatedRouterParams(event, academicPeriodParamsSchema.parse);

  return academicRequest(
    event,
    session.tenant.id,
    { method: "DELETE", path: `years/${encodeId(id)}/periods/${encodeId(periodId)}` },
    payload => okResponseSchema.parse(payload),
  );
});
