import { idParamsSchema } from "@athena/contracts";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler } from "nuxt/server";

/** academic-service answers only for learners linked to the signed-in account. */
export default defineHandler(async (event) => {
  const session = await requireAuthenticatedSession(event);
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  return sendLearnerPhoto(event, `family/learners/${encodeId(id)}`, session.tenant.id, session.user.id);
});
