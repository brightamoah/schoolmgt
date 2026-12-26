import { publishTimetableResponseSchema, publishTimetableWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { getDatabase } from "../../../../../utils/db";
import { setTimetablePublished } from "../../../../../utils/schedule";

defineRouteMeta({
  openAPI: {
    tags: ["schedule"],
    summary: "Publish or hide the timetable of a term",
    operationId: "publishTimetable",
    responses: {
      200: { description: "Success" },
      422: { description: "TIMETABLE_EMPTY" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, publishTimetableWithTenantRequestSchema.parse);
  await withTenant(getDatabase(event), input.tenant_id, tx =>
    setTimetablePublished(tx, input.tenant_id, input));
  return publishTimetableResponseSchema.parse({
    data: { published: input.published },
  });
});
