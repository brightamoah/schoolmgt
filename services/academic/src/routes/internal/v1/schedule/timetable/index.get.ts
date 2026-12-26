import { timetableResponseSchema, timetableWithTenantQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { getDatabase } from "../../../../../utils/db";
import { loadTimetable } from "../../../../../utils/schedule";

defineRouteMeta({
  openAPI: {
    tags: ["schedule"],
    summary: "The timetable of a term, drafts included",
    operationId: "getTimetable",
    responses: {
      200: { description: "Success" },
      404: { description: "PERIOD_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, timetableWithTenantQuerySchema.parse);
  const data = await withTenant(getDatabase(event), query.tenant_id, tx =>
    loadTimetable(tx, query.tenant_id, query.institution_id, query.academic_period_id));
  return timetableResponseSchema.parse({ data });
});
