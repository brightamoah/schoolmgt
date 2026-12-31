import { idParamsSchema, savedLearnerResponseSchema, updateLearnerRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Learners"],
    summary: "Update learner profile",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "learners.manage");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, updateLearnerRequestSchema.parse);
  assertOwnChange(input.change, session.user.id);

  const { data, repeated } = await studentRequest(
    event,
    session.tenant.id,
    {
      method: "PUT",
      path: `learners/${encodeId(id)}`,
      body: { ...input, actor_user_id: session.user.id },
    },
    payload => savedLearnerResponseSchema.parse(payload),
  );
  if (repeated) markRepeated(event);
  return { data };
});
