import { idParamsSchema } from "@athena/contracts";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "learners.manage");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  return changeLearnerPhoto(event, session.tenant.id, id, null);
});
