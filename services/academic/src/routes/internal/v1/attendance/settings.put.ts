import type { AttendanceSettings } from "@athena/contracts";
import { attendanceSettingsResponseSchema, updateAttendanceSettingsWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { upsertAttendanceSettings } from "../../../../queries/attendance/settings";
import { loadAttendanceSettings, settingsValues } from "../../../../utils/attendance";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["attendance"],
    summary: "Save register settings",
    description: "Creates or replaces the register rules of one institution.",
    operationId: "updateAttendanceSettings",
    responses: {
      200: { description: "Saved settings" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: AttendanceSettings }> => {
  const input = await readValidatedBody(event, updateAttendanceSettingsWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const settings = await withTenant(db, input.tenant_id, async (tx) => {
    await upsertAttendanceSettings(tx, input.tenant_id, input.institution_id, settingsValues(input));
    return loadAttendanceSettings(tx, input.tenant_id, input.institution_id);
  });
  return attendanceSettingsResponseSchema.parse({ data: settings });
});
