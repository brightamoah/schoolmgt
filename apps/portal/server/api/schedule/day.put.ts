import { saveSchoolDayRequestSchema, schoolDayResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Schedule"],
    summary: "Update school day period structure",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "schedule.manage");
  const input = await readValidatedBody(event, saveSchoolDayRequestSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);

  return scheduleRequest(
    event,
    session.tenant.id,
    { method: "PUT", path: "day", body: input },
    payload => schoolDayResponseSchema.parse(payload),
  );
});
