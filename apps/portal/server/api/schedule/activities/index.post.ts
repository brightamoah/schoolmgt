import { activityInputSchema, activityResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Schedule"],
    summary: "Create a school activity",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "schedule.manage");
  const input = await readValidatedBody(event, activityInputSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);

  return scheduleRequest(
    event,
    session.tenant.id,
    {
      method: "POST",
      path: "activities",
      body: { ...input, actor_user_id: session.user.id },
    },
    payload => activityResponseSchema.parse(payload),
  );
});
