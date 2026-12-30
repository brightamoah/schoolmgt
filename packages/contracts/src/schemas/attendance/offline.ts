import type { AttendanceDay, ClassRegister, RegisterSession, RegisterSummary } from "./registers";
import { z } from "zod";
import { apiEnvelopeSchema, compiled, institutionScopeSchema, isoDateSchema, uuidV7Schema } from "../common";
import {
  absenceReasonSchema,
  attendanceActorSchema,
  markSchema,
  periodRefSchema,
  registerLearnerSchema,
  registerSessionSchema,
  registerStatusSchema,
  schoolClosureSchema,
  yearRefSchema,
} from "./registers";
import { registerDateProblem, summariseMarks } from "./rules";

/** How many days a device keeps on each side of today. */
export const OFFLINE_DAYS = 7;

export const attendanceOfflineQuerySchema = z.object({ institution_id: uuidV7Schema });

export const attendanceOfflineWithTenantQuerySchema = z.object({
  ...institutionScopeSchema.shape,
  ...attendanceActorSchema.shape,
  today: isoDateSchema,
});

const offlineLearnerSchema = registerLearnerSchema.omit({ mark: true, approved_absence: true }).extend({
  enrolled_on: isoDateSchema,
  left_on: isoDateSchema.nullable(),
});

const offlineRegisterSchema = z.object({
  class_group_id: uuidV7Schema,
  date: isoDateSchema,
  session: registerSessionSchema,
  register_id: uuidV7Schema,
  status: registerStatusSchema,
  version: z.number().int().positive(),
  taken_by: uuidV7Schema,
  submitted_by: uuidV7Schema.nullable(),
  submitted_at: z.iso.datetime({ offset: true }).nullable(),
  updated_at: z.iso.datetime({ offset: true }),
  marks: z.array(markSchema.extend({ learner_id: uuidV7Schema })),
});

/**
 * What a device needs to take registers without internet: the classes the person teaches, who is in them,
 * the last days' registers and the next days' holidays. `registerFromPack` and `dayFromPack` build the
 * same answers from it as the server gives.
 */
export const attendancePackSchema = z.object({
  institution_id: uuidV7Schema,
  sessions: z.array(registerSessionSchema),
  edit_window_days: z.number().int().nonnegative(),
  can_manage: z.boolean(),
  year: yearRefSchema.nullable(),
  days: z.array(z.object({
    date: isoDateSchema,
    closure: schoolClosureSchema.nullable(),
    period: periodRefSchema.nullable(),
  })),
  classes: z.array(z.object({
    class_group_id: uuidV7Schema,
    name: z.string(),
    code: z.string(),
    level_name: z.string().nullable(),
    learners: z.array(offlineLearnerSchema),
  })),
  registers: z.array(offlineRegisterSchema),
  absences: z.array(z.object({
    learner_id: uuidV7Schema,
    reason: absenceReasonSchema,
    starts_on: isoDateSchema,
    ends_on: isoDateSchema,
  })),
});
export type AttendancePack = z.infer<typeof attendancePackSchema>;

export const attendancePackResponseSchema = compiled(apiEnvelopeSchema(attendancePackSchema));

type PackClass = AttendancePack["classes"][number];

function rosterOn(item: PackClass, date: string) {
  return item.learners.filter(learner =>
    learner.enrolled_on <= date && (learner.left_on === null || learner.left_on > date));
}

/** One register as the server would answer; null when the device does not have that class or day. */
export function registerFromPack(
  pack: AttendancePack,
  key: { class_group_id: string; date: string; session: RegisterSession },
  today: string,
): ClassRegister | null {
  const classGroup = pack.classes.find(item => item.class_group_id === key.class_group_id);
  const day = pack.days.find(item => item.date === key.date);
  if (!classGroup || !day || !pack.year) return null;

  const register = pack.registers.find(item =>
    item.class_group_id === key.class_group_id && item.date === key.date && item.session === key.session);
  if (!register && !pack.sessions.includes(key.session)) return null;

  const marks = new Map(register?.marks.map(({ learner_id, ...mark }) => [learner_id, mark]));
  const locked = pack.year.status === "closed"
    ? "year_closed"
    : (register ? null : day.closure)
      ?? registerDateProblem(key.date, today, pack.edit_window_days, pack.can_manage);

  return {
    class_group_id: classGroup.class_group_id,
    institution_id: pack.institution_id,
    class_name: classGroup.name,
    level_name: classGroup.level_name,
    date: key.date,
    session: key.session,
    sessions: pack.sessions,
    year: pack.year,
    period: day.period,
    register_id: register?.register_id ?? null,
    status: register?.status ?? null,
    version: register?.version ?? 0,
    taken_by: register?.taken_by ?? null,
    submitted_by: register?.submitted_by ?? null,
    submitted_at: register?.submitted_at ?? null,
    updated_at: register?.updated_at ?? null,
    editable: locked === null,
    locked_reason: locked,
    learners: rosterOn(classGroup, key.date).map(({ enrolled_on: _from, left_on: _until, ...learner }) => ({
      ...learner,
      mark: marks.get(learner.learner_id) ?? null,
      approved_absence: pack.absences.find(absence =>
        absence.learner_id === learner.learner_id
        && absence.starts_on <= key.date
        && absence.ends_on >= key.date)?.reason ?? null,
    })),
    corrections: [],
  };
}

/** The counts of one register, as the list of a day shows them. */
export function summariseRegister(register: ClassRegister): RegisterSummary {
  const marks = register.learners.flatMap(learner => (learner.mark
    ? [learner.mark.status]
    : []));
  const totals = summariseMarks(marks);
  return {
    session: register.session,
    register_id: register.register_id,
    status: register.status,
    expected: register.learners.length,
    marked: marks.length,
    attended: totals.attended,
    late: totals.counts.late,
    absent: totals.unauthorised,
    authorised: totals.authorised,
    submitted_at: register.submitted_at,
  };
}

/** The list of a day as the server would answer; null when the device does not have that day. */
export function dayFromPack(pack: AttendancePack, date: string, today: string): AttendanceDay | null {
  const day = pack.days.find(item => item.date === date);
  if (!day || !pack.year) return null;
  return {
    date,
    today,
    sessions: pack.sessions,
    school_day: day.closure === null,
    closure: day.closure,
    editable: day.closure === null
      && pack.year.status !== "closed"
      && registerDateProblem(date, today, pack.edit_window_days, pack.can_manage) === null,
    year: pack.year,
    period: day.period,
    classes: pack.classes.map(item => ({
      class_group_id: item.class_group_id,
      name: item.name,
      code: item.code,
      level_name: item.level_name,
      is_my_class: true,
      registers: pack.sessions.map(session =>
        summariseRegister(registerFromPack(pack, { class_group_id: item.class_group_id, date, session }, today)!)),
    })),
  };
}
