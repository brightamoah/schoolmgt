import { z } from "zod";
import { apiEnvelopeSchema, compiled, isoDateSchema, tenantScopeSchema, uuidV7Schema } from "../common";
import { learnerSexSchema } from "../student/learners";
import {
  absenceReasonSchema,
  attendanceActorSchema,
  attendanceStatusSchema,
  periodRefSchema,
  registerSessionSchema,
} from "./registers";

export const attendanceCountsSchema = z.object({
  present: z.number().int().nonnegative(),
  late: z.number().int().nonnegative(),
  absent: z.number().int().nonnegative(),
  excused: z.number().int().nonnegative(),
  sick: z.number().int().nonnegative(),
  suspended: z.number().int().nonnegative(),
  remote: z.number().int().nonnegative(),
  not_expected: z.number().int().nonnegative(),
});

export const attendanceTotalsSchema = z.object({
  counts: attendanceCountsSchema,
  counted: z.number().int().nonnegative(),
  attended: z.number().int().nonnegative(),
  authorised: z.number().int().nonnegative(),
  unauthorised: z.number().int().nonnegative(),
  /** Percent with one decimal; `null` when no submitted register counted the learner. */
  rate: z.number().min(0).max(100).nullable(),
});
export type AttendanceTotals = z.infer<typeof attendanceTotalsSchema>;

/** Date range for reports; at most a year so one request stays cheap. */
const rangeFields = {
  from: isoDateSchema,
  to: isoDateSchema,
};

function validRange<T extends { from: string; to: string }>(value: T) {
  return value.from <= value.to;
}

const rangeMessage = {
  message: "The start date must be on or before the end date.",
  path: ["to"],
};

// ---------------------------------------------------------------------------------------------
// Class report
// ---------------------------------------------------------------------------------------------

const classReportFields = {
  institution_id: uuidV7Schema,
  /** One class, or every class of `academic_year_id` the person may see. */
  class_group_id: uuidV7Schema.optional(),
  academic_year_id: uuidV7Schema.optional(),
  ...rangeFields,
};

function oneScope(value: { class_group_id?: string | undefined; academic_year_id?: string | undefined }) {
  return Boolean(value.class_group_id) !== Boolean(value.academic_year_id);
}

const scopeMessage = {
  message: "Choose a class, or an academic year for all its classes.",
  path: ["class_group_id"],
};

export const classReportQuerySchema = z
  .object(classReportFields)
  .refine(validRange, rangeMessage)
  .refine(oneScope, scopeMessage);
export type ClassReportQuery = z.infer<typeof classReportQuerySchema>;

export const classReportWithTenantQuerySchema = z
  .object({
    ...tenantScopeSchema.shape,
    ...attendanceActorSchema.shape,
    ...classReportFields,
  })
  .refine(validRange, rangeMessage)
  .refine(oneScope, scopeMessage);

export const classReportLearnerSchema = z.object({
  learner_id: uuidV7Schema,
  admission_number: z.string(),
  first_name: z.string(),
  last_name: z.string(),
  preferred_name: z.string().nullable(),
  sex: learnerSexSchema.nullable(),
  class_name: z.string(),
  totals: attendanceTotalsSchema,
  /** At or below the school's low-attendance rate. */
  low: z.boolean(),
});
export type ClassReportLearner = z.infer<typeof classReportLearnerSchema>;

export const classReportClassSchema = z.object({
  id: uuidV7Schema,
  name: z.string(),
  registers: z.number().int().nonnegative(),
  totals: attendanceTotalsSchema,
});

export const classReportSchema = z.object({
  /** `null` for every class. */
  class_group_id: uuidV7Schema.nullable(),
  classes: z.array(classReportClassSchema),
  from: isoDateSchema,
  to: isoDateSchema,
  /** Submitted registers in the range; drafts are not counted. */
  registers: z.number().int().nonnegative(),
  low_attendance_percent: z.number().int(),
  totals: attendanceTotalsSchema,
  learners: z.array(classReportLearnerSchema),
});
export type ClassReport = z.infer<typeof classReportSchema>;

export const classReportResponseSchema = compiled(apiEnvelopeSchema(classReportSchema));

// ---------------------------------------------------------------------------------------------
// Learner summary
// ---------------------------------------------------------------------------------------------

export const learnerAttendanceQuerySchema = z
  .object({
    /** The learner's school; its time zone decides what "today" is. */
    institution_id: uuidV7Schema,
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
  })
  .refine(value => !value.from || !value.to || value.from <= value.to, rangeMessage);
export type LearnerAttendanceQuery = z.infer<typeof learnerAttendanceQuerySchema>;

/** Without a range the service uses the current term (or year) of the learner's enrolment. */
export const learnerAttendanceWithTenantQuerySchema = z
  .object({
    ...tenantScopeSchema.shape,
    institution_id: uuidV7Schema,
    today: isoDateSchema,
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
  })
  .refine(value => !value.from || !value.to || value.from <= value.to, rangeMessage);

export const absenceEntrySchema = z.object({
  date: isoDateSchema,
  session: registerSessionSchema,
  class_name: z.string(),
  status: attendanceStatusSchema,
  reason: absenceReasonSchema.nullable(),
  minutes_late: z.number().int().nullable(),
  note: z.string().nullable(),
});
export type AbsenceEntry = z.infer<typeof absenceEntrySchema>;

export const learnerAttendanceSchema = z.object({
  learner_id: uuidV7Schema,
  from: isoDateSchema,
  to: isoDateSchema,
  period: periodRefSchema.nullable(),
  totals: attendanceTotalsSchema,
  /** The most recent marks that were not plain `present`, newest first (at most 20). */
  recent: z.array(absenceEntrySchema),
});
export type LearnerAttendance = z.infer<typeof learnerAttendanceSchema>;

export const learnerAttendanceResponseSchema = apiEnvelopeSchema(learnerAttendanceSchema);
