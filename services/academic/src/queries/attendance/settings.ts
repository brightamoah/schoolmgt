import type { RegistersPerDay } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { attendanceSettings } from "@athena/database";

export type AttendanceSettingsValues = {
  registersPerDay: RegistersPerDay;
  editWindowDays: number;
  weekendRegisters: boolean;
  lowAttendancePercent: number;
  notifyAbsences: boolean;
};

export async function findAttendanceSettings(db: DbClient, tenantId: string, institutionId: string) {
  const row = await db.query.attendanceSettings.findFirst({
    where: { tenantId, institutionId },
  });
  return row ?? null;
}

export async function upsertAttendanceSettings(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  values: AttendanceSettingsValues,
) {
  const [row] = await db
    .insert(attendanceSettings)
    .values({ tenantId, institutionId, ...values })
    .onConflictDoUpdate({
      target: [attendanceSettings.tenantId, attendanceSettings.institutionId],
      set: {
        ...values,
        updatedAt: new Date(),
      },
    })
    .returning();
  return row!;
}
