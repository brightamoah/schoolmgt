import { addHolidaysRequestSchema, addHolidaysResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Schedule"],
    summary: "Load public holidays",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "schedule.manage");
  const input = await readValidatedBody(event, addHolidaysRequestSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);

  const answer = await scheduleRequest(
    event,
    session.tenant.id,
    {
      method: "POST",
      path: "holidays",
      body: { ...input, actor_user_id: session.user.id },
    },
    payload => addHolidaysResponseSchema.parse(payload),
  );
  const { added } = answer.data;
  setToast(event, added === 0
    ? "none"
    : "", {
    params: { count: added },
  });
  return answer;
});
