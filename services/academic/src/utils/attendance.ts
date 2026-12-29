import type {
  AttendanceActor,
  AttendanceDay,
  AttendanceSettings,
  AttendanceStatus,
  ClassRegister,
  ClassReport,
  LearnerAttendance,
  RegisterSession,
  RegisterSummary,
  SchoolClosure,
} from "@athena/contracts";
import type { DbClient } from "@athena/database";
import type { AttendanceSettingsValues } from "../queries/attendance/settings";
import {
  activityOccurrences,
  addDays,
  DEFAULT_ATTENDANCE_SETTINGS,
  emptyCounts,
  isSchoolHoliday,
  isWeekend,
  registerDateProblem,
  sessionsFor,
  summariseCounts,
  summariseMarks,
} from "@athena/contracts";
import { approvedAbsencesOn } from "../queries/attendance/absences";
import { findYearForDate, findYearWithPeriodOn, yearHasPeriods } from "../queries/attendance/calendar";
import {
  advanceRegister,
  countClassMarks,
  countSubmittedRegisters,
  findLatestEnrolment,
  findRegister,
  findRegisterClass,
  insertCorrections,
  insertRegister,
  listLearnerMarks,
  listLearnersInClasses,
  listRegisterClasses,
  listRegistersOn,
  listRosterOn,
  upsertMarks,
} from "../queries/attendance/registers";
import { findAttendanceSettings } from "../queries/attendance/settings";
import { listActivities } from "../queries/scheduling/activities";
import { findLearner } from "../queries/student/learners";
import { normaliseMark, statusChanges, unmarkedLearners } from "./attendanceRules";
import { academicErrors, attendanceErrors, studentErrors } from "./errors";
import { toActivity } from "./schedule";

export type Actor = {
  userId: string;
  scope: AttendanceActor["actor_scope"];
  canManage: boolean;
};

export function actorFrom(input: AttendanceActor): Actor {
  return { userId: input.actor_user_id, scope: input.actor_scope, canManage: input.actor_can_manage };
}

export async function loadAttendanceSettings(
  db: DbClient,
  tenantId: string,
  institutionId: string,
): Promise<AttendanceSettings> {
  const row = await findAttendanceSettings(db, tenantId, institutionId);
  if (!row) return { institution_id: institutionId, ...DEFAULT_ATTENDANCE_SETTINGS };
  return {
    institution_id: institutionId,
    registers_per_day: row.registersPerDay,
    edit_window_days: row.editWindowDays,
    weekend_registers: row.weekendRegisters,
    low_attendance_percent: row.lowAttendancePercent,
    notify_absences: row.notifyAbsences,
  };
}

export function settingsValues(input: Omit<AttendanceSettings, "institution_id">): AttendanceSettingsValues {
  return {
    registersPerDay: input.registers_per_day,
    editWindowDays: input.edit_window_days,
    weekendRegisters: input.weekend_registers,
    lowAttendancePercent: input.low_attendance_percent,
    notifyAbsences: input.notify_absences,
  };
}

type YearOnDate = { id: string; periods: unknown[] };

/** Why there are no lessons on `date`: a weekend, a holiday of the whole school, or a break between terms. */
async function findClosure(
  db: DbClient,
  tenantId: string,
  key: { institutionId: string; date: string },
  year: YearOnDate,
  settings: AttendanceSettings,
): Promise<SchoolClosure | null> {
  const { institutionId, date } = key;
  if (!settings.weekend_registers && isWeekend(date)) return "weekend";
  const holidays = (await listActivities(db, tenantId, institutionId, { from: date, to: date }))
    .map(toActivity)
    .filter(isSchoolHoliday);
  if (activityOccurrences(holidays, date, date).length > 0) return "holiday";
  return year.periods.length === 0 && await yearHasPeriods(db, tenantId, year.id)
    ? "between_terms"
    : null;
}

type ClassContext = {
  classGroup: NonNullable<Awaited<ReturnType<typeof findRegisterClass>>>;
  settings: AttendanceSettings;
  year: NonNullable<Awaited<ReturnType<typeof findYearWithPeriodOn>>>;
  closure: SchoolClosure | null;
};

/** Loads a class for attendance work and checks the actor may use it. */
async function loadClassContext(
  db: DbClient,
  tenantId: string,
  key: { institutionId: string; classGroupId: string; date: string },
  actor: Actor,
): Promise<ClassContext> {
  const { date } = key;
  const classGroup = await findRegisterClass(db, tenantId, key.classGroupId);
  if (!classGroup || classGroup.institutionId !== key.institutionId) throw academicErrors.classNotFound();
  if (actor.scope === "assigned" && !classGroup.teachers.some(teacher => teacher.userId === actor.userId)) {
    throw attendanceErrors.notClassTeacher();
  }

  const year = await findYearWithPeriodOn(db, tenantId, classGroup.academicYearId, date);
  if (!year) throw academicErrors.yearNotFound();
  if (date < year.startsOn || date > year.endsOn) throw attendanceErrors.dateOutsideYear();

  const settings = await loadAttendanceSettings(db, tenantId, classGroup.institutionId);
  const closure = await findClosure(db, tenantId, key, year, settings);
  return { classGroup, settings, year, closure };
}

type LockedReason = NonNullable<ClassRegister["locked_reason"]>;

function lockedReason(
  context: ClassContext,
  date: string,
  today: string,
  actor: Actor,
  exists: boolean,
): LockedReason | null {
  if (context.year.status === "closed") return "year_closed";
  if (context.classGroup.status === "archived") return "class_archived";
  // A register taken before the day became a holiday can still be corrected.
  if (context.closure && !exists) return context.closure;
  return registerDateProblem(date, today, context.settings.edit_window_days, actor.canManage);
}

const lockedErrors: Record<LockedReason, () => Error> = {
  year_closed: academicErrors.yearClosed,
  class_archived: attendanceErrors.classArchived,
  weekend: attendanceErrors.notSchoolDay,
  holiday: attendanceErrors.onHoliday,
  between_terms: attendanceErrors.betweenTerms,
  future: attendanceErrors.futureDate,
  outside_window: attendanceErrors.windowPassed,
};

type RegisterKey = { institutionId: string; classGroupId: string; date: string; session: RegisterSession };

/** Builds the register screen: the class roster that day with each learner's mark. */
export async function loadClassRegister(
  db: DbClient,
  tenantId: string,
  key: RegisterKey,
  actor: Actor,
  today: string,
): Promise<ClassRegister> {
  const context = await loadClassContext(db, tenantId, key, actor);
  return buildRegister(db, tenantId, context, key, actor, today);
}

async function buildRegister(
  db: DbClient,
  tenantId: string,
  context: ClassContext,
  key: RegisterKey,
  actor: Actor,
  today: string,
): Promise<ClassRegister> {
  const sessions = sessionsFor(context.settings.registers_per_day);
  const [roster, register] = await Promise.all([
    listRosterOn(db, tenantId, [key.classGroupId], key.date),
    findRegister(db, tenantId, key.classGroupId, key.date, key.session),
  ]);
  if (!register && !sessions.includes(key.session)) throw attendanceErrors.invalidSession();

  const marks = new Map((register?.records ?? []).map(record => [record.learnerId, record]));
  const period = context.year.periods[0] ?? null;
  const locked = lockedReason(context, key.date, today, actor, register !== null);
  const absences = await approvedAbsencesOn(db, tenantId, roster.map(row => row.learnerId), key.date);

  return {
    class_group_id: context.classGroup.id,
    institution_id: context.classGroup.institutionId,
    class_name: context.classGroup.name,
    level_name: context.classGroup.level?.name ?? null,
    date: key.date,
    session: key.session,
    sessions,
    year: { id: context.year.id, name: context.year.name, status: context.year.status },
    period: period
      ? { id: period.id, name: period.name }
      : null,
    register_id: register?.id ?? null,
    status: register?.status ?? null,
    version: register?.version ?? 0,
    taken_by: register?.takenBy ?? null,
    submitted_by: register?.submittedBy ?? null,
    submitted_at: register?.submittedAt?.toISOString() ?? null,
    updated_at: register?.updatedAt.toISOString() ?? null,
    editable: locked === null,
    locked_reason: locked,
    learners: roster.map(({ learner }) => {
      const mark = marks.get(learner.id);
      return {
        learner_id: learner.id,
        admission_number: learner.admissionNumber,
        first_name: learner.firstName,
        middle_name: learner.middleName,
        last_name: learner.lastName,
        preferred_name: learner.preferredName,
        sex: learner.sex,
        learner_status: learner.status,
        mark: mark
          ? {
              status: mark.status,
              reason: mark.reason,
              minutes_late: mark.minutesLate,
              note: mark.note,
            }
          : null,
        approved_absence: absences.get(learner.id) ?? null,
      };
    }),
    corrections: (register?.records ?? [])
      .flatMap(record => record.corrections.map(correction => ({
        learner_id: record.learnerId,
        from_status: correction.fromStatus,
        to_status: correction.toStatus,
        reason: correction.reason,
        corrected_by: correction.correctedBy,
        corrected_at: correction.correctedAt.toISOString(),
      })))
      .sort((a, b) => b.corrected_at.localeCompare(a.corrected_at)),
  };
}

export type SaveRegisterCommand = RegisterKey & {
  version: number;
  submit: boolean;
  correctionReason: string | null;
  marks: Parameters<typeof normaliseMark>[0][];
};

/**
 * Saves marks for one register in the caller's transaction. Refuses stale versions, learners who
 * are not in the class that day, incomplete submissions and unexplained changes to submitted
 * registers; every change to a submitted mark is kept as a correction. `absentIds` are the learners to
 * tell guardians about: marked absent when today's register was submitted, and not already this morning.
 */
export async function saveClassRegister(
  db: DbClient,
  tenantId: string,
  command: SaveRegisterCommand,
  actor: Actor,
  today: string,
): Promise<{ register: ClassRegister; absentIds: string[] }> {
  const context = await loadClassContext(db, tenantId, command, actor);
  const sessions = sessionsFor(context.settings.registers_per_day);
  const existing = await findRegister(db, tenantId, command.classGroupId, command.date, command.session);
  const locked = lockedReason(context, command.date, today, actor, existing !== null);
  if (locked) throw lockedErrors[locked]();
  if (!existing && !sessions.includes(command.session)) throw attendanceErrors.invalidSession();

  const roster = await listRosterOn(db, tenantId, [command.classGroupId], command.date);
  const rosterIds = roster.map(row => row.learnerId);
  const onRoster = new Set(rosterIds);
  if (command.marks.some(mark => !onRoster.has(mark.learner_id))) throw attendanceErrors.learnerNotInClass();

  const marks = command.marks.map(normaliseMark);
  const stored = new Map((existing?.records ?? []).map(record => [record.learnerId, record.status as AttendanceStatus]));
  const wasSubmitted = existing?.status === "submitted";

  const changes = wasSubmitted
    ? statusChanges(stored, marks)
    : [];
  if (changes.length > 0 && !command.correctionReason) throw attendanceErrors.correctionReasonRequired();

  if (wasSubmitted || command.submit) {
    const missing = unmarkedLearners(rosterIds, stored, command.marks);
    if (missing.length > 0) throw attendanceErrors.registerIncomplete(missing.length);
  }

  const submitting = command.submit && !wasSubmitted;
  const submitValues = submitting
    ? {
        status: "submitted" as const,
        submittedBy: actor.userId,
        submittedAt: new Date(),
      }
    : {};

  let registerId: string;
  if (existing) {
    const advanced = await advanceRegister(db, tenantId, existing.id, command.version, submitValues);
    if (!advanced) throw attendanceErrors.registerChanged();
    registerId = existing.id;
  }
  else {
    if (command.version !== 0) throw attendanceErrors.registerChanged();
    const created = await insertRegister(db, {
      tenantId,
      institutionId: context.classGroup.institutionId,
      classGroupId: command.classGroupId,
      academicYearId: context.year.id,
      academicPeriodId: context.year.periods[0]?.id ?? null,
      date: command.date,
      session: command.session,
      takenBy: actor.userId,
    });
    if (!created) throw attendanceErrors.registerChanged();
    registerId = created.id;
    if (submitting) await advanceRegister(db, tenantId, registerId, created.version, submitValues);
  }

  const saved = await upsertMarks(db, tenantId, registerId, actor.userId, marks);
  const recordIds = new Map(saved.map(row => [row.learnerId, row.id]));
  await insertCorrections(
    db,
    changes.map(change => ({
      tenantId,
      recordId: recordIds.get(change.learnerId)!,
      fromStatus: change.from,
      toStatus: change.to,
      reason: command.correctionReason!,
      correctedBy: actor.userId,
    })),
  );

  const register = await buildRegister(db, tenantId, context, command, actor, today);
  return {
    register,
    absentIds: submitting && command.date === today && context.settings.notify_absences
      ? await newlyAbsent(db, tenantId, register)
      : [],
  };
}

async function newlyAbsent(db: DbClient, tenantId: string, register: ClassRegister): Promise<string[]> {
  const absent = register.learners
    .filter(learner => learner.mark?.status === "absent")
    .map(learner => learner.learner_id);
  if (register.session !== "afternoon") return absent;
  const morning = await findRegister(db, tenantId, register.class_group_id, register.date, "morning");
  const told = new Set((morning?.status === "submitted"
    ? morning.records
    : []).filter(record => record.status === "absent").map(record => record.learnerId));
  return absent.filter(id => !told.has(id));
}

/** Every class's registers for one day, for the attendance home page. */
export async function loadAttendanceDay(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  date: string,
  actor: Actor,
  today: string,
): Promise<AttendanceDay> {
  const settings = await loadAttendanceSettings(db, tenantId, institutionId);
  const sessions = sessionsFor(settings.registers_per_day);
  const year = await findYearForDate(db, tenantId, institutionId, date);

  if (!year) {
    return {
      date,
      today,
      sessions,
      school_day: settings.weekend_registers || !isWeekend(date),
      closure: settings.weekend_registers || !isWeekend(date)
        ? null
        : "weekend",
      editable: false,
      year: null,
      period: null,
      classes: [],
    };
  }

  const closure = await findClosure(db, tenantId, { institutionId, date }, year, settings);
  const allClasses = await listRegisterClasses(db, tenantId, year.id);
  const classes = allClasses.filter(item =>
    actor.scope === "all" || item.teachers.some(teacher => teacher.userId === actor.userId));
  const classIds = classes.map(item => item.id);

  const [roster, registers] = await Promise.all([
    listRosterOn(db, tenantId, classIds, date),
    listRegistersOn(db, tenantId, classIds, date),
  ]);

  const expected = new Map<string, number>();
  for (const row of roster) expected.set(row.classGroupId, (expected.get(row.classGroupId) ?? 0) + 1);

  const period = year.periods[0] ?? null;
  const editable = closure === null
    && year.status !== "closed"
    && registerDateProblem(date, today, settings.edit_window_days, actor.canManage) === null;

  return {
    date,
    today,
    sessions,
    school_day: closure === null,
    closure,
    editable,
    year: { id: year.id, name: year.name, status: year.status },
    period: period
      ? { id: period.id, name: period.name }
      : null,
    classes: classes.map((item) => {
      const own = registers.filter(register => register.classGroupId === item.id);
      const shown = [
        ...new Set<RegisterSession>([
          ...sessions,
          ...own.map(register => register.session),
        ]),
      ];
      return {
        class_group_id: item.id,
        name: item.name,
        code: item.code,
        level_name: item.level?.name ?? null,
        is_my_class: item.teachers.some(teacher => teacher.userId === actor.userId),
        registers: shown.map((session): RegisterSummary => {
          const register = own.find(candidate => candidate.session === session);
          const totals = summariseMarks((register?.records ?? []).map(record => record.status));
          return {
            session,
            register_id: register?.id ?? null,
            status: register?.status ?? null,
            expected: expected.get(item.id) ?? 0,
            marked: register?.records.length ?? 0,
            attended: totals.attended,
            late: totals.counts.late,
            absent: totals.unauthorised,
            authorised: totals.authorised,
            submitted_at: register?.submittedAt?.toISOString() ?? null,
          };
        }),
      };
    }),
  };
}

/** The classes of a report: one, or every class of a year. Class teachers only get their own. */
async function reportClasses(
  db: DbClient,
  tenantId: string,
  key: { institutionId: string; classGroupId?: string | undefined; academicYearId?: string | undefined },
  actor: Actor,
): Promise<{ id: string; name: string }[]> {
  const teaches = (item: { teachers: { userId: string }[] }) =>
    actor.scope === "all" || item.teachers.some(teacher => teacher.userId === actor.userId);
  if (!key.classGroupId) {
    return (await listRegisterClasses(db, tenantId, key.academicYearId!))
      .filter(item => item.institutionId === key.institutionId && teaches(item));
  }

  const classGroup = await findRegisterClass(db, tenantId, key.classGroupId);
  if (!classGroup || classGroup.institutionId !== key.institutionId) throw academicErrors.classNotFound();
  if (!teaches(classGroup)) throw attendanceErrors.notClassTeacher();
  return [classGroup];
}

/** Attendance per class and learner over a date range (submitted registers only). */
export async function loadClassReport(
  db: DbClient,
  tenantId: string,
  key: { institutionId: string; classGroupId?: string | undefined; academicYearId?: string | undefined },
  range: { from: string; to: string },
  actor: Actor,
): Promise<ClassReport> {
  const classes = await reportClasses(db, tenantId, key, actor);
  const ids = classes.map(item => item.id);
  const names = new Map(classes.map(item => [item.id, item.name]));

  const [settings, learners, marks, registers] = await Promise.all([
    loadAttendanceSettings(db, tenantId, key.institutionId),
    listLearnersInClasses(db, tenantId, ids, range.from, range.to),
    countClassMarks(db, tenantId, ids, range.from, range.to),
    countSubmittedRegisters(db, tenantId, ids, range.from, range.to),
  ]);

  const total = emptyCounts();
  const byClass = new Map(ids.map(id => [
    id,
    emptyCounts(),
  ]));
  const byLearner = new Map(learners.map(({ learnerId }) => [
    learnerId,
    emptyCounts(),
  ]));
  for (const { classGroupId, learnerId, status, marks: amount } of marks) {
    total[status] += amount;
    for (const counts of [
      byClass.get(classGroupId),
      byLearner.get(learnerId),
    ]) {
      if (counts) counts[status] += amount;
    }
  }

  return {
    class_group_id: key.classGroupId ?? null,
    classes: classes.map(item => ({
      id: item.id,
      name: item.name,
      registers: registers.get(item.id) ?? 0,
      totals: summariseCounts(byClass.get(item.id)!),
    })),
    from: range.from,
    to: range.to,
    registers: ids.reduce((sum, id) => sum + (registers.get(id) ?? 0), 0),
    low_attendance_percent: settings.low_attendance_percent,
    totals: summariseCounts(total),
    learners: learners.map(({ learner, classGroupId }) => {
      const totals = summariseCounts(byLearner.get(learner.id)!);
      return {
        learner_id: learner.id,
        admission_number: learner.admissionNumber,
        first_name: learner.firstName,
        last_name: learner.lastName,
        preferred_name: learner.preferredName,
        sex: learner.sex,
        class_name: names.get(classGroupId)!,
        totals,
        low: totals.rate !== null && totals.rate <= settings.low_attendance_percent,
      };
    }),
  };
}

/**
 * A learner's attendance over a range. Without one, the term (or else the year) of the learner's
 * latest enrolment up to today; without any enrolment, the last 30 days.
 */
export async function loadLearnerAttendance(
  db: DbClient,
  tenantId: string,
  learnerId: string,
  query: { institution_id: string; from?: string | undefined; to?: string | undefined; today: string },
): Promise<LearnerAttendance> {
  const learner = await findLearner(db, tenantId, learnerId);
  if (!learner || learner.institutionId !== query.institution_id) throw studentErrors.learnerNotFound();

  let from = query.from;
  let to = query.to;
  let period: LearnerAttendance["period"] = null;

  if (!from || !to) {
    const enrolment = await findLatestEnrolment(db, tenantId, learnerId);
    const year = enrolment
      ? await findYearWithPeriodOn(db, tenantId, enrolment.academicYearId, query.today)
      : null;
    const term = year?.periods[0] ?? null;
    if (term) period = { id: term.id, name: term.name };

    const defaultFrom = term?.startsOn ?? year?.startsOn ?? addDays(query.today, -30);
    const defaultTo = year
      ? (query.today < year.endsOn
          ? query.today
          : year.endsOn)
      : query.today;
    from ??= defaultFrom;
    to ??= defaultTo < from
      ? from
      : defaultTo;
  }

  const marks = await listLearnerMarks(db, tenantId, learnerId, from, to);
  return {
    learner_id: learnerId,
    from,
    to,
    period,
    totals: summariseMarks(marks.map(mark => mark.status)),
    recent: marks
      .filter(mark => mark.status !== "present")
      .slice(0, 20)
      .map(mark => ({
        date: mark.register.date,
        session: mark.register.session,
        class_name: mark.register.classGroup.name,
        status: mark.status,
        reason: mark.reason,
        minutes_late: mark.minutesLate,
        note: mark.note,
      })),
  };
}
