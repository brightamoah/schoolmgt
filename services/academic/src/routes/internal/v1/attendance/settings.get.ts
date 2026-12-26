import type { AttendanceSettings } from "@athena/contracts";
import { attendanceSettingsResponseSchema, attendanceSettingsWithTenantQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { loadAttendanceSettings } from "../../../../utils/attendance";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["attendance"],
    summary: "Register settings",
    description: "How many registers a school takes each day, how far back teachers may mark, weekends and the low-attendance flag. Defaults when none are saved.",
    operationId: "getAttendanceSettings",
    responses: {
      200: { description: "Settings" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: AttendanceSettings }> => {
  const query = await getValidatedQuery(event, attendanceSettingsWithTenantQuerySchema.parse);
  const db = getDatabase(event);
  const settings = await withTenant(db, query.tenant_id, tx =>
    loadAttendanceSettings(tx, query.tenant_id, query.institution_id));
  return attendanceSettingsResponseSchema.parse({ data: settings });
});
