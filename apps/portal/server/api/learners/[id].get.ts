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

  return studentRequest(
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
});
