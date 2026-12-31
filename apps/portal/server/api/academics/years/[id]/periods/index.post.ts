import {
  academicPeriodInputSchema,
  academicYearResponseSchema,
  idParamsSchema,
} from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Academics"],
    summary: "Create an academic term",
  },
});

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
