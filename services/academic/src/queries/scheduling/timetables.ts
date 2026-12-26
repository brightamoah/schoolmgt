import type { SlotKind } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { scheduleSettings, timeSlots, timetableEntries, timetablePublications } from "@athena/database";
import { and, eq, notInArray } from "drizzle-orm";

export type SlotValues = { name: string; kind: SlotKind; startsAt: string; endsAt: string };

export type LessonValues = {
  institutionId: string;
  academicPeriodId: string;
  classGroupId: string;
  slotId: string;
  weekday: number;
  courseId: string;
  teacherUserId: string | null;
  room: string | null;
};

export async function findScheduleSettings(db: DbClient, tenantId: string, institutionId: string) {
  const row = await db.query.scheduleSettings.findFirst({
    where: { tenantId, institutionId },
    columns: { weekdays: true },
  });
  return row ?? null;
}

export async function upsertScheduleSettings(db: DbClient, tenantId: string, institutionId: string, weekdays: number[]) {
  await db
    .insert(scheduleSettings)
    .values({ tenantId, institutionId, weekdays })
    .onConflictDoUpdate({
      target: [scheduleSettings.tenantId, scheduleSettings.institutionId],
      set: {
        weekdays,
        updatedAt: new Date(),
      },
    });
}

export async function listTimeSlots(db: DbClient, tenantId: string, institutionId: string) {
  return db.query.timeSlots.findMany({
    where: { tenantId, institutionId },
    orderBy: { startsAt: "asc" },
  });
}

export async function insertTimeSlots(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  slots: SlotValues[],
) {
  if (slots.length === 0) return;
  await db.insert(timeSlots).values(slots.map(slot => ({ tenantId, institutionId, ...slot })));
}

export async function updateTimeSlot(db: DbClient, tenantId: string, id: string, values: SlotValues) {
  await db
    .update(timeSlots)
    .set(values)
    .where(and(eq(timeSlots.tenantId, tenantId), eq(timeSlots.id, id)));
}

/** Fails with a foreign key violation while a removed slot still has lessons. */
export async function deleteOtherTimeSlots(db: DbClient, tenantId: string, institutionId: string, keepIds: string[]) {
  await db
    .delete(timeSlots)
    .where(and(
      eq(timeSlots.tenantId, tenantId),
      eq(timeSlots.institutionId, institutionId),
      keepIds.length > 0
        ? notInArray(timeSlots.id, keepIds)
        : undefined,
    ));
}

/** Lessons on days the school no longer teaches, or in slots that are no longer lessons. */
export async function hasLessonsOutside(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  weekdays: number[],
): Promise<boolean> {
  const row = await db.query.timetableEntries.findFirst({
    where: {
      tenantId,
      institutionId,
      OR: [
        {
          weekday: { notIn: weekdays },
        },
        {
          slot: {
            kind: { ne: "lesson" },
          },
        },
      ],
    },
    columns: { id: true },
  });
  return row !== undefined;
}

export async function findInstitutionPeriod(db: DbClient, tenantId: string, institutionId: string, id: string) {
  const row = await db.query.academicPeriods.findFirst({
    where: {
      tenantId,
      id,
      academicYear: { institutionId },
    },
  });
  return row ?? null;
}

/** The term that covers any day of the week; the later one when a week holds two. */
export async function findPeriodBetween(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  from: string,
  to: string,
) {
  const row = await db.query.academicPeriods.findFirst({
    where: {
      tenantId,
      academicYear: { institutionId },
      startsOn: { lte: to },
      endsOn: { gte: from },
    },
    orderBy: { startsOn: "desc" },
  });
  return row ?? null;
}

export async function listTimetableEntries(
  db: DbClient,
  tenantId: string,
  academicPeriodId: string,
  classGroupId?: string,
) {
  return db.query.timetableEntries.findMany({
    where: {
      tenantId,
      academicPeriodId,
      ...(classGroupId
        ? { classGroupId }
        : {}),
    },
    orderBy: { weekday: "asc" },
  });
}

/** What a teacher already teaches on a weekday, in every school of the tenant. */
export async function listTeacherLessons(db: DbClient, tenantId: string, teacherUserId: string, weekday: number) {
  return db.query.timetableEntries.findMany({
    where: { tenantId, teacherUserId, weekday },
    columns: { classGroupId: true, academicPeriodId: true, slotId: true },
    with: {
      slot: {
        columns: { startsAt: true, endsAt: true },
      },
      period: {
        columns: { startsOn: true, endsOn: true },
      },
    },
  });
}

export async function upsertLesson(db: DbClient, tenantId: string, values: LessonValues) {
  const [row] = await db
    .insert(timetableEntries)
    .values({ tenantId, ...values })
    .onConflictDoUpdate({
      target: [
        timetableEntries.tenantId,
        timetableEntries.academicPeriodId,
        timetableEntries.classGroupId,
        timetableEntries.weekday,
        timetableEntries.slotId,
      ],
      set: {
        courseId: values.courseId,
        teacherUserId: values.teacherUserId,
        room: values.room,
        updatedAt: new Date(),
      },
    })
    .returning();
  return row!;
}

export async function deleteLesson(
  db: DbClient,
  tenantId: string,
  cell: Pick<LessonValues, "academicPeriodId" | "classGroupId" | "weekday" | "slotId">,
) {
  await db.delete(timetableEntries).where(and(
    eq(timetableEntries.tenantId, tenantId),
    eq(timetableEntries.academicPeriodId, cell.academicPeriodId),
    eq(timetableEntries.classGroupId, cell.classGroupId),
    eq(timetableEntries.weekday, cell.weekday),
    eq(timetableEntries.slotId, cell.slotId),
  ));
}

export async function insertLessons(db: DbClient, tenantId: string, lessons: LessonValues[]) {
  if (lessons.length === 0) return;
  await db.insert(timetableEntries).values(lessons.map(lesson => ({ tenantId, ...lesson })));
}

export async function isTimetablePublished(db: DbClient, tenantId: string, academicPeriodId: string) {
  const row = await db.query.timetablePublications.findFirst({
    where: { tenantId, academicPeriodId },
    columns: { id: true },
  });
  return row !== undefined;
}

export async function publishTimetable(
  db: DbClient,
  values: { tenantId: string; institutionId: string; academicPeriodId: string; publishedByUserId: string },
) {
  await db.insert(timetablePublications).values(values).onConflictDoNothing();
}

export async function unpublishTimetable(db: DbClient, tenantId: string, academicPeriodId: string) {
  await db.delete(timetablePublications).where(and(
    eq(timetablePublications.tenantId, tenantId),
    eq(timetablePublications.academicPeriodId, academicPeriodId),
  ));
}
