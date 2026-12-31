import { hasPermission, scheduleWeekQuerySchema, scheduleWeekResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Schedule"],
    summary: "Get weekly school schedule",
  },
});

/** One week: lessons, activities and names in a single request. */
export default defineHandler(async (event) => {
  const session = await requirePermission(event, "academics.view");
  const query = await getValidatedQuery(event, scheduleWeekQuerySchema.parse);
  await requireInstitution(event, session.tenant.id, query.institution_id);
  const drafts = hasPermission(session.user.permissions ?? [], "schedule.manage")
    ? "1"
    : "0";

  const { data } = await scheduleRequest(
    event,
    session.tenant.id,
    {
      method: "GET",
      path: "week",
      query: { ...query, drafts },
    },
    payload => scheduleWeekResponseSchema.parse(payload),
  );
  return {
    data: await withTeachers(event, session.tenant.id, data),
  };
});
