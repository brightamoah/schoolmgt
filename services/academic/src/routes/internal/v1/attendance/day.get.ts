import type { AttendanceDay } from "@athena/contracts";
import { attendanceDayResponseSchema, dayWithTenantQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { actorFrom, loadAttendanceDay } from "../../../../utils/attendance";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["attendance"],
    summary: "Registers for a day",
    description: "Every class of the year containing the date (only the actor's classes for teachers) with the state and counts of each register.",
    operationId: "getAttendanceDay",
    responses: {
      200: { description: "Day overview" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: AttendanceDay }> => {
  const query = await getValidatedQuery(event, dayWithTenantQuerySchema.parse);
  const db = getDatabase(event);
  const day = await withTenant(db, query.tenant_id, tx =>
    loadAttendanceDay(tx, query.tenant_id, query.institution_id, query.date, actorFrom(query), query.today));
  return attendanceDayResponseSchema.parse({ data: day });
});
