import type {
  Activity,
  ActivityInput,
  SaveSchoolDayInput,
  ScheduleWeek,
  SchoolDay,
  SetLessonInput,
  Timetable,
  TimetableEntry,
} from "@athena/contracts";
import type { AcademicPeriod, DbClient, TimeSlotRow, TimetableEntryRow } from "@athena/database";
import type { listActivities } from "../queries/scheduling/activities";
import { activityOccurrences, addDays, DEFAULT_WEEKDAYS, isSchoolHoliday, SCHEDULE_TONES, timesOverlap, weekStart } from "@athena/contracts";
import { findClass, listClasses } from "../queries/academic/classes";
import { listCourses } from "../queries/academic/courses";
import * as activityQueries from "../queries/scheduling/activities";
import * as queries from "../queries/scheduling/timetables";
import { listLearnerClassIds } from "../queries/student/family";
import {
  academicErrors,
  assessmentErrors,
  isForeignKeyViolation,
  isUniqueViolation,
  scheduleErrors,
  studentErrors,
  violatedConstraint,
} from "./errors";
import { loadFamilyLearners } from "./family";

type ActivityRowWithClass = Awaited<ReturnType<typeof listActivities>>[number];

/** Postgres `time` arrives as `HH:MM:SS`. */
function clock(value: string): string {
  return value.slice(0, 5);
}

export function toActivity(row: ActivityRowWithClass): Activity {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    audience: row.audience,
    starts_on: row.startsOn,
    ends_on: row.endsOn,
    starts_at: row.startsAt && clock(row.startsAt),
    ends_at: row.endsAt && clock(row.endsAt),
    location: row.location,
    class_group_id: row.classGroupId,
    class_name: row.classGroup?.name ?? null,
    repeat_until: row.repeatUntil,
  };
}

function toSlot(row: TimeSlotRow) {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    starts_at: clock(row.startsAt),
    ends_at: clock(row.endsAt),
  };
}

export function toEntry(row: TimetableEntryRow): TimetableEntry {
  return {
    id: row.id,
    class_group_id: row.classGroupId,
    slot_id: row.slotId,
    weekday: row.weekday,
    course_id: row.courseId,
    teacher_user_id: row.teacherUserId,
    room: row.room,
  };
}

export async function loadSchoolDay(db: DbClient, tenantId: string, institutionId: string): Promise<SchoolDay> {
  const settings = await queries.findScheduleSettings(db, tenantId, institutionId);
  const slots = await queries.listTimeSlots(db, tenantId, institutionId);
  return {
    weekdays: settings?.weekdays ?? [...DEFAULT_WEEKDAYS],
    slots: slots.map(toSlot),
  };
}

/** Replaces the school day. Slots keep their id, so their lessons stay; a slot in use cannot go. */
export async function saveSchoolDay(db: DbClient, tenantId: string, input: SaveSchoolDayInput): Promise<SchoolDay> {
  const institutionId = input.institution_id;
  const known = new Set((await queries.listTimeSlots(db, tenantId, institutionId)).map(slot => slot.id));
  const kept = input.slots.flatMap(slot => (slot.id && known.has(slot.id)
    ? [
        { ...slot, id: slot.id },
      ]
    : []));
  if (new Set(kept.map(slot => slot.id)).size !== kept.length) throw scheduleErrors.slotNotFound();

  try {
    await queries.deleteOtherTimeSlots(db, tenantId, institutionId, kept.map(slot => slot.id));
  }
  catch (error) {
    if (isForeignKeyViolation(error)) throw scheduleErrors.slotInUse();
    throw error;
  }

  const values = (slot: SaveSchoolDayInput["slots"][number]) => ({
    name: slot.name,
    kind: slot.kind,
    startsAt: slot.starts_at,
    endsAt: slot.ends_at,
  });
  for (const slot of kept) await queries.updateTimeSlot(db, tenantId, slot.id, values(slot));
  await queries.insertTimeSlots(
    db,
    tenantId,
    institutionId,
    input.slots.filter(slot => !slot.id || !known.has(slot.id)).map(values),
  );
  await queries.upsertScheduleSettings(db, tenantId, institutionId, input.weekdays);
  if (await queries.hasLessonsOutside(db, tenantId, institutionId, input.weekdays)) throw scheduleErrors.slotInUse();
  return loadSchoolDay(db, tenantId, institutionId);
}

function toPeriod(row: AcademicPeriod) {
  return {
    id: row.id,
    name: row.name,
    starts_on: row.startsOn,
    ends_on: row.endsOn,
  };
}

async function buildTimetable(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  period: AcademicPeriod | null,
  drafts: boolean,
): Promise<Timetable> {
  const day = await loadSchoolDay(db, tenantId, institutionId);
  if (!period) {
    return {
      day,
      period: null,
      published: false,
      entries: [],
      classes: [],
      courses: [],
    };
  }

  const published = await queries.isTimetablePublished(db, tenantId, period.id);
  const entries = published || drafts
    ? await queries.listTimetableEntries(db, tenantId, period.id)
    : [];
  const classes = await listClasses(db, tenantId, institutionId, period.academicYearId);
  const courses = await listCourses(db, tenantId, institutionId);
  const taught = new Set(entries.map(entry => entry.classGroupId));
  const used = new Set(entries.map(entry => entry.courseId));
  // UUIDv7 ids sort by creation, so a new subject takes the next colour and moves nobody else's.
  const tones = new Map(courses
    .map(item => item.id)
    .sort()
    .map((id, index) => [id, index % SCHEDULE_TONES]));

  return {
    day,
    period: toPeriod(period),
    published,
    entries: entries.map(toEntry),
    classes: classes
      .filter(item => item.status === "active" || taught.has(item.id))
      .map(item => ({ id: item.id, name: item.name })),
    courses: courses
      .filter(item => item.status === "active" || used.has(item.id))
      .map(item => ({ id: item.id, name: item.name, tone: tones.get(item.id) ?? 0 })),
  };
}

export async function loadTimetable(db: DbClient, tenantId: string, institutionId: string, periodId: string) {
  const period = await queries.findInstitutionPeriod(db, tenantId, institutionId, periodId);
  if (!period) throw academicErrors.periodNotFound();
  return buildTimetable(db, tenantId, institutionId, period, true);
}

/** The lessons and activities of the week a date belongs to. */
export async function loadScheduleWeek(
  db: DbClient,
  tenantId: string,
  input: { institution_id: string; date: string; drafts: boolean },
): Promise<ScheduleWeek> {
  const from = weekStart(input.date);
  const to = addDays(from, 6);
  const period = await queries.findPeriodBetween(db, tenantId, input.institution_id, from, to);
  const timetable = await buildTimetable(db, tenantId, input.institution_id, period, input.drafts);
  const rows = await activityQueries.listActivities(db, tenantId, input.institution_id, { from, to });
  return {
    ...timetable,
    week_start: from,
    activities: happeningBetween(rows.map(toActivity), from, to),
  };
}

function happeningBetween(items: Activity[], from: string, to: string): Activity[] {
  const happening = new Set(activityOccurrences(items, from, to).map(item => item.activity.id));
  return items.filter(item => happening.has(item.id));
}

/** Adds whole-school holidays, leaving out days that already have one. Returns how many were added. */
export async function addHolidays(
  db: DbClient,
  tenantId: string,
  input: { institution_id: string; actor_user_id: string; holidays: { title: string; date: string }[] },
): Promise<number> {
  const dates = input.holidays.map(item => item.date).sort();
  const range = {
    from: dates[0]!,
    to: dates.at(-1)!,
  };
  const existing = (await activityQueries.listActivities(db, tenantId, input.institution_id, range))
    .map(toActivity)
    .filter(isSchoolHoliday);
  const taken = activityOccurrences(existing, range.from, range.to);
  const added = input.holidays.filter(({ date }) =>
    !taken.some(item => item.starts_on <= date && item.ends_on >= date));

  await activityQueries.insertHolidays(db, added.map(({ title, date }) => ({
    tenantId,
    institutionId: input.institution_id,
    createdByUserId: input.actor_user_id,
    title,
    category: "holiday" as const,
    audience: "everyone" as const,
    startsOn: date,
    endsOn: date,
  })));
  return added.length;
}

/** One learner's week for their family: published lessons of their class, and public activities. */
export async function loadFamilyWeek(
  db: DbClient,
  learnerId: string,
  query: { tenant_id: string; user_id: string; institution_id: string; date: string },
): Promise<ScheduleWeek> {
  const tenantId = query.tenant_id;
  const learner = (await loadFamilyLearners(db, tenantId, query.user_id)).find(item => item.id === learnerId);
  if (!learner || learner.institution_id !== query.institution_id) throw studentErrors.learnerNotFound();

  const from = weekStart(query.date);
  const to = addDays(from, 6);
  const classGroupIds = await listLearnerClassIds(db, tenantId, learnerId);
  const period = await queries.findPeriodBetween(db, tenantId, query.institution_id, from, to);
  const timetable = await buildTimetable(db, tenantId, query.institution_id, period, false);
  const entries = timetable.entries.filter(entry => classGroupIds.includes(entry.class_group_id));
  const courseIds = new Set(entries.map(entry => entry.course_id));
  const rows = await activityQueries.listActivities(db, tenantId, query.institution_id, { from, to }, { classGroupIds });

  return {
    ...timetable,
    entries,
    classes: timetable.classes.filter(item => classGroupIds.includes(item.id)),
    courses: timetable.courses.filter(item => courseIds.has(item.id)),
    week_start: from,
    activities: happeningBetween(rows.map(toActivity), from, to),
  };
}

const lessonConflicts: Record<string, () => Error> = {
  scheduling_entries_teacher_unique: scheduleErrors.teacherBusy,
  scheduling_entries_room_unique: scheduleErrors.roomBusy,
};

/** Unique indexes stop double booking inside a school even when two people save at once. */
function rethrowLessonConflict(error: unknown): never {
  if (isUniqueViolation(error)) {
    const toHttpError = lessonConflicts[violatedConstraint(error) ?? ""];
    if (toHttpError) throw toHttpError();
  }
  throw error;
}

/** Fills, changes or empties one cell of a class's week. */
export async function setLesson(db: DbClient, tenantId: string, input: SetLessonInput): Promise<TimetableEntry | null> {
  const institutionId = input.institution_id;
  const period = await queries.findInstitutionPeriod(db, tenantId, institutionId, input.academic_period_id);
  if (!period) throw academicErrors.periodNotFound();
  if (period.status === "closed") throw scheduleErrors.periodClosed();

  const cell = {
    academicPeriodId: period.id,
    classGroupId: input.class_group_id,
    weekday: input.weekday,
    slotId: input.slot_id,
  };
  if (!input.course_id) {
    await queries.deleteLesson(db, tenantId, cell);
    return null;
  }

  const classGroup = await findClass(db, tenantId, input.class_group_id);
  if (!classGroup || classGroup.institutionId !== institutionId || classGroup.academicYearId !== period.academicYearId) {
    throw academicErrors.classNotFound();
  }
  const day = await loadSchoolDay(db, tenantId, institutionId);
  const slot = day.slots.find(item => item.id === input.slot_id);
  if (!slot || slot.kind !== "lesson" || !day.weekdays.includes(input.weekday)) throw scheduleErrors.slotNotFound();
  const courses = await listCourses(db, tenantId, institutionId);
  if (!courses.some(course => course.id === input.course_id)) throw assessmentErrors.courseNotFound();

  if (input.teacher_user_id) {
    // Covers other schools of the tenant too, whose lessons may start at different times.
    const lessons = await queries.listTeacherLessons(db, tenantId, input.teacher_user_id, input.weekday);
    const busy = lessons.some(lesson =>
      !(lesson.classGroupId === cell.classGroupId && lesson.academicPeriodId === period.id && lesson.slotId === slot.id)
      && lesson.period.startsOn <= period.endsOn
      && lesson.period.endsOn >= period.startsOn
      && timesOverlap(slot, {
        starts_at: clock(lesson.slot.startsAt),
        ends_at: clock(lesson.slot.endsAt),
      }));
    if (busy) throw scheduleErrors.teacherBusy();
  }

  try {
    return toEntry(await queries.upsertLesson(db, tenantId, {
      ...cell,
      institutionId,
      courseId: input.course_id,
      teacherUserId: input.teacher_user_id,
      room: input.room,
    }));
  }
  catch (error) {
    return rethrowLessonConflict(error);
  }
}

export async function setTimetablePublished(
  db: DbClient,
  tenantId: string,
  input: { institution_id: string; academic_period_id: string; published: boolean; actor_user_id: string },
) {
  const period = await queries.findInstitutionPeriod(db, tenantId, input.institution_id, input.academic_period_id);
  if (!period) throw academicErrors.periodNotFound();
  if (!input.published) {
    await queries.unpublishTimetable(db, tenantId, period.id);
    return;
  }
  if ((await queries.listTimetableEntries(db, tenantId, period.id)).length === 0) throw scheduleErrors.timetableEmpty();
  await queries.publishTimetable(db, {
    tenantId,
    institutionId: input.institution_id,
    academicPeriodId: period.id,
    publishedByUserId: input.actor_user_id,
  });
}

/** Starts a term from another term of the same year. Never overwrites lessons. */
export async function copyTimetable(
  db: DbClient,
  tenantId: string,
  input: { institution_id: string; from_period_id: string; to_period_id: string },
): Promise<number> {
  const from = await queries.findInstitutionPeriod(db, tenantId, input.institution_id, input.from_period_id);
  const to = await queries.findInstitutionPeriod(db, tenantId, input.institution_id, input.to_period_id);
  if (!from || !to) throw academicErrors.periodNotFound();
  if (to.status === "closed") throw scheduleErrors.periodClosed();
  // Classes belong to one year, so their lessons cannot move to another.
  if (from.id === to.id || from.academicYearId !== to.academicYearId) throw scheduleErrors.copyYear();
  if ((await queries.listTimetableEntries(db, tenantId, to.id)).length > 0) throw scheduleErrors.timetableNotEmpty();

  const lessons = await queries.listTimetableEntries(db, tenantId, from.id);
  try {
    await queries.insertLessons(db, tenantId, lessons.map(lesson => ({
      institutionId: lesson.institutionId,
      academicPeriodId: to.id,
      classGroupId: lesson.classGroupId,
      slotId: lesson.slotId,
      weekday: lesson.weekday,
      courseId: lesson.courseId,
      teacherUserId: lesson.teacherUserId,
      room: lesson.room,
    })));
  }
  catch (error) {
    if (isUniqueViolation(error)) throw scheduleErrors.timetableNotEmpty();
    throw error;
  }
  return lessons.length;
}

export async function saveActivity(
  db: DbClient,
  tenantId: string,
  input: ActivityInput & { actor_user_id: string },
  id?: string,
): Promise<Activity> {
  if (input.class_group_id) {
    const classGroup = await findClass(db, tenantId, input.class_group_id);
    if (classGroup?.institutionId !== input.institution_id) throw academicErrors.classNotFound();
  }
  const values = {
    title: input.title,
    description: input.description,
    category: input.category,
    audience: input.audience,
    startsOn: input.starts_on,
    endsOn: input.ends_on,
    startsAt: input.starts_at,
    endsAt: input.ends_at,
    location: input.location,
    classGroupId: input.class_group_id,
    repeatUntil: input.repeat_until,
  };
  const saved = id
    ? await activityQueries.updateActivity(db, tenantId, input.institution_id, id, values)
    : await activityQueries.insertActivity(db, {
        ...values,
        tenantId,
        institutionId: input.institution_id,
        createdByUserId: input.actor_user_id,
      });
  const row = saved && await activityQueries.findActivity(db, tenantId, saved.id);
  if (!row) throw scheduleErrors.activityNotFound();
  return toActivity(row);
}
