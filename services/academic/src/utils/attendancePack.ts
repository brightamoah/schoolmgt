import type { AttendancePack, SchoolClosure } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import type { Actor } from "./attendance";
import {
  activityOccurrences,
  addDays,
  isSchoolHoliday,
  isWeekend,
  OFFLINE_DAYS,
  sessionsFor,
} from "@athena/contracts";
import { listApprovedAbsences } from "../queries/attendance/absences";
import { findYearForDate, listYearPeriods } from "../queries/attendance/calendar";
import { listRegisterClasses, listRegistersBetween, listRosterBetween } from "../queries/attendance/registers";
import { listActivities } from "../queries/scheduling/activities";
import { loadAttendanceSettings } from "./attendance";
import { toActivity } from "./schedule";

/**
 * What a device keeps to take registers without internet. Only classes the person teaches, also for people
 * who may see every class: a lost device should not hold the whole school.
 */
export async function loadAttendancePack(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  actor: Actor,
  today: string,
): Promise<AttendancePack> {
  const settings = await loadAttendanceSettings(db, tenantId, institutionId);
  const year = await findYearForDate(db, tenantId, institutionId, today);
  const pack: AttendancePack = {
    institution_id: institutionId,
    sessions: sessionsFor(settings.registers_per_day),
    edit_window_days: settings.edit_window_days,
    can_manage: actor.canManage,
    year: year && { id: year.id, name: year.name, status: year.status },
    days: [],
    classes: [],
    registers: [],
    absences: [],
  };
  if (!year) return pack;

  const from = laterOf(addDays(today, -OFFLINE_DAYS), year.startsOn);
  const to = earlierOf(addDays(today, OFFLINE_DAYS), year.endsOn);
  const range = { from, to };

  const classes = (await listRegisterClasses(db, tenantId, year.id))
    .filter(item => item.institutionId === institutionId && item.teachers.some(teacher => teacher.userId === actor.userId));
  if (classes.length === 0) return pack;

  const ids = classes.map(item => item.id);
  const [periods, activities, roster, registers] = await Promise.all([
    listYearPeriods(db, tenantId, year.id),
    listActivities(db, tenantId, institutionId, range),
    listRosterBetween(db, tenantId, ids, range),
    listRegistersBetween(db, tenantId, ids, range),
  ]);
  const absences = await listApprovedAbsences(db, tenantId, [
    ...new Set(roster.map(row => row.learner.id)),
  ], range);
  const holidays = activities.map(toActivity).filter(isSchoolHoliday);

  for (let date = from; date <= to; date = addDays(date, 1)) {
    const period = periods.find(item => item.startsOn <= date && item.endsOn >= date);
    let closure: SchoolClosure | null = null;
    if (!settings.weekend_registers && isWeekend(date)) closure = "weekend";
    else if (activityOccurrences(holidays, date, date).length > 0) closure = "holiday";
    else if (!period && periods.length > 0) closure = "between_terms";
    pack.days.push({
      date,
      closure,
      period: period
        ? { id: period.id, name: period.name }
        : null,
    });
  }

  pack.classes = classes.map(item => ({
    class_group_id: item.id,
    name: item.name,
    code: item.code,
    level_name: item.level?.name ?? null,
    learners: roster.filter(row => row.classGroupId === item.id).map(({ learner, enrolledOn, leftOn }) => ({
      learner_id: learner.id,
      admission_number: learner.admissionNumber,
      first_name: learner.firstName,
      middle_name: learner.middleName,
      last_name: learner.lastName,
      preferred_name: learner.preferredName,
      sex: learner.sex,
      learner_status: learner.status,
      enrolled_on: enrolledOn,
      left_on: leftOn,
    })),
  }));
  pack.registers = registers.map(register => ({
    class_group_id: register.classGroupId,
    date: register.date,
    session: register.session,
    register_id: register.id,
    status: register.status,
    version: register.version,
    taken_by: register.takenBy,
    submitted_by: register.submittedBy,
    submitted_at: register.submittedAt?.toISOString() ?? null,
    updated_at: register.updatedAt.toISOString(),
    marks: register.records.map(record => ({
      learner_id: record.learnerId,
      status: record.status,
      reason: record.reason,
      minutes_late: record.minutesLate,
      note: record.note,
    })),
  }));
  pack.absences = absences.map(absence => ({
    learner_id: absence.learnerId,
    reason: absence.reason,
    starts_on: absence.startsOn,
    ends_on: absence.endsOn,
  }));
  return pack;
}

function laterOf(a: string, b: string): string {
  return a > b
    ? a
    : b;
}

function earlierOf(a: string, b: string): string {
  return a < b
    ? a
    : b;
}
