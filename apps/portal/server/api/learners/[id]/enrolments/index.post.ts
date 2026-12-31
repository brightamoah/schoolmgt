import { enrolLearnerRequestSchema, idParamsSchema, learnerResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Learners"],
    summary: "Enrol a learner in a class",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "learners.manage");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, enrolLearnerRequestSchema.parse);

  return studentRequest(
    event,
    session.tenant.id,
    { method: "POST", path: `learners/${encodeId(id)}/enrolments`, body: input },
    payload => learnerResponseSchema.parse(payload),
  );
});
