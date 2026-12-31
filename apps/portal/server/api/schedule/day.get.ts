import { schoolDayQuerySchema, schoolDayResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Schedule"],
    summary: "Get school day period structure",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "academics.view");
  const query = await getValidatedQuery(event, schoolDayQuerySchema.parse);
  await requireInstitution(event, session.tenant.id, query.institution_id);

  return scheduleRequest(
    event,
    session.tenant.id,
    { method: "GET", path: "day", query },
    payload => schoolDayResponseSchema.parse(payload),
  );
});
