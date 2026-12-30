import { z } from "zod";
import {
  apiEnvelopeSchema,
  institutionScopeSchema,
  isoDateSchema,
  optionalTextSchema,
  tenantScopeSchema,
  uuidV7Schema,
} from "../common";
import { learnerSexSchema, learnerStatusSchema } from "../student/learners";
import { deviceChangeSchema } from "../system/deviceChange";

/** Mirrors `attendance.attendance_status`. */
export const attendanceStatusSchema = z.enum([
  "present",
  "late",
  "absent",
  "excused",
  "sick",
  "suspended",
  "remote",
  "not_expected",
]);
export type AttendanceStatus = z.infer<typeof attendanceStatusSchema>;

/** Mirrors `attendance.absence_reason`. */
export const absenceReasonSchema = z.enum([
  "illness",
  "medical_appointment",
  "family",
  "bereavement",
  "religious",
  "transport",
  "weather",
  "school_activity",
  "unknown",
  "other",
]);
export type AbsenceReason = z.infer<typeof absenceReasonSchema>;

/** Mirrors `attendance.register_session`. */
export const registerSessionSchema = z.enum(["daily", "morning", "afternoon"]);
export type RegisterSession = z.infer<typeof registerSessionSchema>;

/** Mirrors `attendance.register_status`. */
export const registerStatusSchema = z.enum(["draft", "submitted"]);
export type RegisterStatus = z.infer<typeof registerStatusSchema>;

/** Mirrors `attendance.registers_per_day`. */
export const registersPerDaySchema = z.enum(["once", "twice"]);
export type RegistersPerDay = z.infer<typeof registersPerDaySchema>;

/**
 * Who is asking, as decided by the portal from the live session: people with
 * `attendance.manage` see and change every class (`all`); teachers only the classes they are
 * assigned to (`assigned`). Query strings carry the boolean as text.
 */
export const attendanceActorSchema = z.object({
  actor_user_id: uuidV7Schema,
  actor_scope: z.enum(["all", "assigned"]),
  actor_can_manage: z.union([
    z.boolean(),
    z.stringbool(),
  ]),
});
export type AttendanceActor = z.infer<typeof attendanceActorSchema>;

/** Why there are no lessons on a day. */
export const schoolClosureSchema = z.enum(["weekend", "holiday", "between_terms"]);
export type SchoolClosure = z.infer<typeof schoolClosureSchema>;

/** Today in the school's time zone, computed by the portal from the institution's settings. */
const todayField = { today: isoDateSchema };

// ---------------------------------------------------------------------------------------------
// Day overview
// ---------------------------------------------------------------------------------------------

export const dayQuerySchema = z.object({
  institution_id: uuidV7Schema,
  /** Defaults to today in the school's time zone. */
  date: isoDateSchema.optional(),
});
export type DayQuery = z.infer<typeof dayQuerySchema>;

export const dayWithTenantQuerySchema = z.object({
  ...institutionScopeSchema.shape,
  ...attendanceActorSchema.shape,
  ...todayField,
  date: isoDateSchema,
});

export const registerSummarySchema = z.object({
  session: registerSessionSchema,
  register_id: uuidV7Schema.nullable(),
  status: registerStatusSchema.nullable(),
  /** Learners on the roster that day. */
  expected: z.number().int().nonnegative(),
  marked: z.number().int().nonnegative(),
  attended: z.number().int().nonnegative(),
  late: z.number().int().nonnegative(),
  absent: z.number().int().nonnegative(),
  authorised: z.number().int().nonnegative(),
  submitted_at: z.iso.datetime({ offset: true }).nullable(),
});
export type RegisterSummary = z.infer<typeof registerSummarySchema>;

export const dayClassSchema = z.object({
  class_group_id: uuidV7Schema,
  name: z.string(),
  code: z.string(),
  level_name: z.string().nullable(),
  is_my_class: z.boolean(),
  registers: z.array(registerSummarySchema),
});
export type DayClass = z.infer<typeof dayClassSchema>;

export const periodRefSchema = z.object({
  id: uuidV7Schema,
  name: z.string(),
});

export const yearRefSchema = z.object({
  id: uuidV7Schema,
  name: z.string(),
  status: z.enum(["planned", "active", "closed"]),
});

export const attendanceDaySchema = z.object({
  date: isoDateSchema,
  today: isoDateSchema,
  sessions: z.array(registerSessionSchema),
  school_day: z.boolean(),
  /** Why it is not a school day. */
  closure: schoolClosureSchema.nullable(),
  /** Whether the actor may take registers on this date (future dates and old dates for teachers are read-only). */
  editable: z.boolean(),
  year: yearRefSchema.nullable(),
  period: periodRefSchema.nullable(),
  classes: z.array(dayClassSchema),
});
export type AttendanceDay = z.infer<typeof attendanceDaySchema>;

export const attendanceDayResponseSchema = apiEnvelopeSchema(attendanceDaySchema);

// ---------------------------------------------------------------------------------------------
// One register
// ---------------------------------------------------------------------------------------------

const registerKeyFields = {
  /** The class's school; its time zone decides what "today" is. */
  institution_id: uuidV7Schema,
  class_group_id: uuidV7Schema,
  date: isoDateSchema,
  session: registerSessionSchema.default("daily"),
};

export const registerQuerySchema = z.object({
  ...registerKeyFields,
  /** Defaults to today in the school's time zone. */
  date: isoDateSchema.optional(),
});
export type RegisterQuery = z.input<typeof registerQuerySchema>;

export const registerWithTenantQuerySchema = z.object({
  ...tenantScopeSchema.shape,
  ...attendanceActorSchema.shape,
  ...todayField,
  ...registerKeyFields,
});

export const markSchema = z.object({
  status: attendanceStatusSchema,
  reason: absenceReasonSchema.nullable(),
  minutes_late: z.number().int().min(0).max(600).nullable(),
  note: z.string().nullable(),
});
export type Mark = z.infer<typeof markSchema>;

export const registerLearnerSchema = z.object({
  learner_id: uuidV7Schema,
  admission_number: z.string(),
  first_name: z.string(),
  middle_name: z.string().nullable(),
  last_name: z.string(),
  preferred_name: z.string().nullable(),
  sex: learnerSexSchema.nullable(),
  learner_status: learnerStatusSchema,
  mark: markSchema.nullable(),
  /** The reason of an approved absence that covers this day. */
  approved_absence: absenceReasonSchema.nullable(),
});
export type RegisterLearner = z.infer<typeof registerLearnerSchema>;

export const correctionSchema = z.object({
  learner_id: uuidV7Schema,
  from_status: attendanceStatusSchema,
  to_status: attendanceStatusSchema,
  reason: z.string(),
  corrected_by: uuidV7Schema,
  corrected_at: z.iso.datetime({ offset: true }),
});
export type Correction = z.infer<typeof correctionSchema>;

export const classRegisterSchema = z.object({
  class_group_id: uuidV7Schema,
  institution_id: uuidV7Schema,
  class_name: z.string(),
  level_name: z.string().nullable(),
  date: isoDateSchema,
  session: registerSessionSchema,
  sessions: z.array(registerSessionSchema),
  year: yearRefSchema,
  period: periodRefSchema.nullable(),
  register_id: uuidV7Schema.nullable(),
  status: registerStatusSchema.nullable(),
  /** Send back on save; `0` when no register exists yet. */
  version: z.number().int().nonnegative(),
  taken_by: uuidV7Schema.nullable(),
  submitted_by: uuidV7Schema.nullable(),
  submitted_at: z.iso.datetime({ offset: true }).nullable(),
  updated_at: z.iso.datetime({ offset: true }).nullable(),
  /** Whether the actor may save this register now. */
  editable: z.boolean(),
  /** Why it is read-only, when `editable` is false. */
  locked_reason: z.enum([
    "future",
    "outside_window",
    "year_closed",
    "class_archived",
    "weekend",
    "holiday",
    "between_terms",
  ]).nullable(),
  learners: z.array(registerLearnerSchema),
  corrections: z.array(correctionSchema),
});
export type ClassRegister = z.infer<typeof classRegisterSchema>;

export const classRegisterResponseSchema = apiEnvelopeSchema(classRegisterSchema);

export const markInputSchema = z
  .object({
    learner_id: uuidV7Schema,
    status: attendanceStatusSchema,
    reason: absenceReasonSchema.nullish().transform(value => value ?? null),
    minutes_late: z.number().int().min(0).max(600).nullish().transform(value => value ?? null),
    note: optionalTextSchema(300),
  });
export type MarkInput = z.input<typeof markInputSchema>;

const saveRegisterFields = {
  institution_id: uuidV7Schema,
  class_group_id: uuidV7Schema,
  date: isoDateSchema,
  session: registerSessionSchema.default("daily"),
  /** The `version` that was loaded; `0` for a new register. */
  version: z.number().int().nonnegative(),
  /** Submit the register; every learner on the roster must then have a mark. */
  submit: z.boolean().default(false),
  /** Required when a mark of a submitted register changes. */
  correction_reason: optionalTextSchema(300),
  marks: z
    .array(markInputSchema)
    .max(400)
    .refine(marks => new Set(marks.map(mark => mark.learner_id)).size === marks.length, {
      message: "Mark each learner once.",
    }),
  /** Set by devices, which may send the same save twice. */
  change: deviceChangeSchema.optional(),
};

/** Saves marks for one register (all or nothing). */
export const saveRegisterRequestSchema = z.object(saveRegisterFields);
export type SaveRegisterInput = z.input<typeof saveRegisterRequestSchema>;

export const saveRegisterWithTenantRequestSchema = z.object({
  ...tenantScopeSchema.shape,
  ...attendanceActorSchema.shape,
  ...todayField,
  ...saveRegisterFields,
});
