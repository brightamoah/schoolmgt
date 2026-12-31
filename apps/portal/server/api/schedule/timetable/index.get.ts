import { timetableQuerySchema, timetableResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Schedule"],
    summary: "Get class or teacher timetable",
  },
});

/** A term being planned: drafts included, with the names of the teachers. */
export default defineHandler(async (event) => {
  const session = await requirePermission(event, "schedule.manage");
  const query = await getValidatedQuery(event, timetableQuerySchema.parse);
  await requireInstitution(event, session.tenant.id, query.institution_id);

  const { data } = await scheduleRequest(
    event,
    session.tenant.id,
    { method: "GET", path: "timetable", query },
    payload => timetableResponseSchema.parse(payload),
  );
  return {
    data: await withTeachers(event, session.tenant.id, data),
  };
});
