import { z } from "zod";
import { apiEnvelopeSchema, institutionScopeSchema, uuidV7Schema } from "../common";
import { registersPerDaySchema } from "./registers";

const settingsFields = {
  registers_per_day: registersPerDaySchema,
  /** How many days back a teacher may take or change a register (0 = today only). */
  edit_window_days: z.number().int().min(0).max(60),
  /** Saturday and Sunday are school days (weekend classes, boarding schools). */
  weekend_registers: z.boolean(),
  /** Learners at or below this rate (percent) are flagged in reports. */
  low_attendance_percent: z.number().int().min(0).max(100),
  /** Email guardians when a learner is marked absent today. */
  notify_absences: z.boolean(),
};

export const attendanceSettingsSchema = z.object({
  institution_id: uuidV7Schema,
  ...settingsFields,
});
export type AttendanceSettings = z.infer<typeof attendanceSettingsSchema>;

/** Used when a school has not saved its own rules yet. */
export const DEFAULT_ATTENDANCE_SETTINGS = {
  registers_per_day: "once",
  edit_window_days: 3,
  weekend_registers: false,
  low_attendance_percent: 90,
  notify_absences: false,
} as const satisfies Omit<AttendanceSettings, "institution_id">;

export const attendanceSettingsResponseSchema = apiEnvelopeSchema(attendanceSettingsSchema);

export const attendanceSettingsQuerySchema = z.object({
  institution_id: uuidV7Schema,
});

export const attendanceSettingsWithTenantQuerySchema = institutionScopeSchema;

export const updateAttendanceSettingsRequestSchema = z.object({
  institution_id: uuidV7Schema,
  ...settingsFields,
});
export type UpdateAttendanceSettingsInput = z.infer<typeof updateAttendanceSettingsRequestSchema>;

export const updateAttendanceSettingsWithTenantRequestSchema = z.object({
  ...institutionScopeSchema.shape,
  ...settingsFields,
});
