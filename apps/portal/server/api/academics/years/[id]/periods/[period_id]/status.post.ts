import {
  academicPeriodParamsSchema,
  academicStatusChangeSchema,
  academicYearResponseSchema,
} from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Academics"],
    summary: "Change academic term status",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "academics.manage");
  const { id, period_id: periodId } = await getValidatedRouterParams(event, academicPeriodParamsSchema.parse);
  const input = await readValidatedBody(event, academicStatusChangeSchema.parse);
  setToast(event, input.status);

  return academicRequest(
    event,
    session.tenant.id,
    { method: "POST", path: `years/${encodeId(id)}/periods/${encodeId(periodId)}/status`, body: input },
    payload => academicYearResponseSchema.parse(payload),
  );
});
