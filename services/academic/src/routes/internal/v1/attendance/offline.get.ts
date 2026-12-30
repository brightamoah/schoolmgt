import type { AttendancePack } from "@athena/contracts";
import { attendanceOfflineWithTenantQuerySchema, attendancePackResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { actorFrom } from "../../../../utils/attendance";
import { loadAttendancePack } from "../../../../utils/attendancePack";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["attendance"],
    summary: "What a device keeps to take registers offline",
    description: "The classes the actor teaches, with their learners, the registers and approved absences of the last days, and the school days of the next ones.",
    operationId: "getAttendancePack",
    responses: {
      200: { description: "Attendance pack" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: AttendancePack }> => {
  const query = await getValidatedQuery(event, attendanceOfflineWithTenantQuerySchema.parse);
  const db = getDatabase(event);
  const pack = await withTenant(db, query.tenant_id, tx =>
    loadAttendancePack(tx, query.tenant_id, query.institution_id, actorFrom(query), query.today));
  return attendancePackResponseSchema.parse({ data: pack });
});
