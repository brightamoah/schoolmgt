import { changeQuerySchema, learnerGuardianParamsSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Learners"],
    summary: "Remove a guardian from a learner",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "learners.manage");
  const { id, guardian_id: guardianId } = await getValidatedRouterParams(event, learnerGuardianParamsSchema.parse);
  const change = await getValidatedQuery(event, changeQuerySchema.parse);

  return changeLearner(event, session, { method: "DELETE", path: `learners/${encodeId(id)}/guardians/${encodeId(guardianId)}` }, change);
});
