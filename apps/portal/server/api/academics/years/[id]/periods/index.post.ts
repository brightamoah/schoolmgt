import {
  academicPeriodInputSchema,
  academicYearResponseSchema,
  idParamsSchema,
} from "@athena/contracts";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "academics.manage");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, academicPeriodInputSchema.parse);

  return academicRequest(
    event,
    session.tenant.id,
    { method: "POST", path: `years/${encodeId(id)}/periods`, body: input },
    payload => academicYearResponseSchema.parse(payload),
  );
});
