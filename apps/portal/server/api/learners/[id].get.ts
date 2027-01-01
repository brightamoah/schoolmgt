import { hasPermission, idParamsSchema, learnerResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Learners"],
    summary: "Get learner profile",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "learners.view");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);

  const answer = await studentRequest(
    event,
    session.tenant.id,
    {
      method: "GET",
      path: `learners/${encodeId(id)}`,
      // Health notes only for people who manage learners.
      query: {
        include_health: hasPermission(session.user.permissions, "learners.manage"),
      },
    },
    payload => learnerResponseSchema.parse(payload),
  );
  // Somebody may manage learners in one school and only see them in this one.
  const { schoolPermissions } = event.context;
  if (schoolPermissions && !schoolPermissions[answer.data.institution_id]?.includes("learners.manage")) {
    const { health: _health, ...data } = answer.data;
    return { data };
  }
  return answer;
});
