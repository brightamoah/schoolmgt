import { activityInputSchema, activityResponseSchema, idParamsSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Schedule"],
    summary: "Update a school activity",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "schedule.manage");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, activityInputSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);

  return scheduleRequest(
    event,
    session.tenant.id,
    {
      method: "PUT",
      path: `activities/${encodeId(id)}`,
      body: { ...input, actor_user_id: session.user.id },
    },
    payload => activityResponseSchema.parse(payload),
  );
});
