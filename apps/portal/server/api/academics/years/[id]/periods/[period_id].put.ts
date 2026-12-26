import {
  academicPeriodInputSchema,
  academicPeriodParamsSchema,
  academicYearResponseSchema,
} from "@athena/contracts";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "academics.manage");
  const { id, period_id: periodId } = await getValidatedRouterParams(event, academicPeriodParamsSchema.parse);
  const input = await readValidatedBody(event, academicPeriodInputSchema.parse);

  return academicRequest(
    event,
    session.tenant.id,
    { method: "PUT", path: `years/${encodeId(id)}/periods/${encodeId(periodId)}`, body: input },
    payload => academicYearResponseSchema.parse(payload),
  );
});
