import {
  academicPeriodInputSchema,
  academicPeriodParamsSchema,
  academicYearResponseSchema,
} from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Academics"],
    summary: "Update an academic term",
  },
});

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
