import {
  educationLevelInputSchema,
  educationLevelResponseSchema,
  idParamsSchema,
} from "@athena/contracts";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "academics.manage");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, educationLevelInputSchema.parse);

  return academicRequest(
    event,
    session.tenant.id,
    { method: "PUT", path: `levels/${encodeId(id)}`, body: input },
    payload => educationLevelResponseSchema.parse(payload),
  );
});
