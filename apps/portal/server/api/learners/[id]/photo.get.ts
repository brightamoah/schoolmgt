import { idParamsSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Learners"],
    summary: "Get learner photo",
  },
});

/** The address alone gives nothing away: every request needs a session that may see learners. */
export default defineHandler(async (event) => {
  const session = await requirePermission(event, "learners.view");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  return sendLearnerPhoto(event, `learners/${encodeId(id)}`, session.tenant.id);
});
