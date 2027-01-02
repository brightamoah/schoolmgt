import { z } from "zod";
import { apiEnvelopeSchema, compiled, institutionScopeSchema, isoDateSchema, optionalTextSchema, uuidV7Schema } from "../common";
import { learnerSexSchema } from "../student/learners";
import { optionalChangeField } from "../system/deviceChange";
import { assessmentActorSchema } from "./assessments";
import { componentKindSchema, gradeBandSchema, resultStatusSchema } from "./grading";
import { DEFAULT_REPORT_CARD_DESIGN, reportCardDesignSchema } from "./reportDesign";

export const assessmentRefSchema = z.object({
  id: uuidV7Schema,
  name: z.string(),
});

export const componentScoreSchema = z.object({
  component_id: uuidV7Schema,
  name: z.string(),
  kind: componentKindSchema,
  weight: z.number().int(),
  percent: z.number().nullable(),
  score: z.number().nullable(),
});
export type ComponentScoreView = z.infer<typeof componentScoreSchema>;

export const learnerSubjectSchema = z.object({
  course_id: uuidV7Schema,
  components: z.array(componentScoreSchema),
  total: z.number().nullable(),
  complete: z.boolean(),
  grade: z.string().nullable(),
  grade_point: z.number().nullable(),
  remark: z.string().nullable(),
  is_pass: z.boolean().nullable(),
  /** `null` unless the school shows positions. */
  position: z.number().int().nullable(),
});
export type LearnerSubjectResult = z.infer<typeof learnerSubjectSchema>;

export const resultComponentSchema = z.object({
  id: uuidV7Schema,
  name: z.string(),
  kind: componentKindSchema,
  weight: z.number().int(),
});

export const resultSchemeSchema = z.object({
  id: uuidV7Schema,
  name: z.string(),
  version: z.number().int(),
  bands: z.array(gradeBandSchema),
});

// ---------------------------------------------------------------------------------------------
// Class results
// ---------------------------------------------------------------------------------------------

const classResultsFields = {
  institution_id: uuidV7Schema,
  class_group_id: uuidV7Schema,
  academic_period_id: uuidV7Schema,
};

export const classResultsQuerySchema = z.object(classResultsFields);
export type ClassResultsQuery = z.infer<typeof classResultsQuerySchema>;

export const classResultsWithTenantQuerySchema = z.object({
  ...institutionScopeSchema.shape,
  ...assessmentActorSchema.shape,
  class_group_id: uuidV7Schema,
  academic_period_id: uuidV7Schema,
});

export const publishResultsRequestSchema = z.object({
  ...classResultsFields,
  ...optionalChangeField,
});
export type PublishResultsInput = z.infer<typeof publishResultsRequestSchema>;

export const publishResultsWithTenantRequestSchema = z.object({
  ...optionalChangeField,
  ...institutionScopeSchema.shape,
  ...assessmentActorSchema.shape,
  class_group_id: uuidV7Schema,
  academic_period_id: uuidV7Schema,
});

export const classResultsSchema = z.object({
  class_group_id: uuidV7Schema,
  class_name: z.string(),
  level_name: z.string().nullable(),
  year: assessmentRefSchema,
  period: assessmentRefSchema,
  status: resultStatusSchema,
  published_at: z.iso.datetime({ offset: true }).nullable(),
  show_positions: z.boolean(),
  scheme: resultSchemeSchema.nullable(),
  components: z.array(resultComponentSchema),
  subjects: z.array(z.object({
    course_id: uuidV7Schema,
    name: z.string(),
    code: z.string(),
    assessments: z.number().int().nonnegative(),
    average: z.number().nullable(),
    highest: z.number().nullable(),
    lowest: z.number().nullable(),
    graded: z.number().int().nonnegative(),
  })),
  learners: z.array(z.object({
    learner_id: uuidV7Schema,
    admission_number: z.string(),
    first_name: z.string(),
    last_name: z.string(),
    preferred_name: z.string().nullable(),
    subjects: z.array(learnerSubjectSchema),
    total: z.number().nullable(),
    average: z.number().nullable(),
    position: z.number().int().nullable(),
  })),
  /** Assessments of the term not yet published (their marks still count in draft results). */
  draft_assessments: z.number().int().nonnegative(),
  /** The actor may publish or reopen these results. */
  can_publish: z.boolean(),
});
export type ClassResults = z.infer<typeof classResultsSchema>;

export const classResultsResponseSchema = apiEnvelopeSchema(classResultsSchema);
export const publishedResultsResponseSchema = classResultsResponseSchema.extend({
  repeated: z.boolean(),
});

// ---------------------------------------------------------------------------------------------
// Report card
// ---------------------------------------------------------------------------------------------

export const reportCardQuerySchema = z.object({
  institution_id: uuidV7Schema,
  /** Defaults to the current term (managers) or the latest published term. */
  academic_period_id: uuidV7Schema.optional(),
});
export type ReportCardQuery = z.infer<typeof reportCardQuerySchema>;

export const reportCardWithTenantQuerySchema = z.object({
  ...institutionScopeSchema.shape,
  ...assessmentActorSchema.shape,
  academic_period_id: uuidV7Schema.optional(),
  today: isoDateSchema,
  /** Learner profile summary: only published results, never drafts. */
  published_only: z.union([
    z.boolean(),
    z.stringbool(),
  ]).default(false),
});

export const reportRemarksSchema = z.object({
  conduct: z.string().nullable(),
  interest: z.string().nullable(),
  class_teacher_remark: z.string().nullable(),
  head_teacher_remark: z.string().nullable(),
  updated_at: z.iso.datetime({ offset: true }).nullable(),
});
export type ReportRemarks = z.infer<typeof reportRemarksSchema>;

export const reportCardSubjectSchema = learnerSubjectSchema.extend({
  name: z.string(),
  code: z.string(),
  class_average: z.number().nullable(),
  highest: z.number().nullable(),
  lowest: z.number().nullable(),
});
export type ReportCardSubject = z.infer<typeof reportCardSubjectSchema>;

export const reportCardSchema = z.object({
  learner: z.object({
    id: uuidV7Schema,
    admission_number: z.string(),
    first_name: z.string(),
    middle_name: z.string().nullable(),
    last_name: z.string(),
    preferred_name: z.string().nullable(),
    sex: learnerSexSchema.nullable(),
    photo_version: z.string().nullable().default(null),
  }),
  class: z.object({
    id: uuidV7Schema,
    name: z.string(),
    level_name: z.string().nullable(),
  }).nullable(),
  year: assessmentRefSchema.nullable(),
  period: assessmentRefSchema.nullable(),
  /** Last day of the current term ("vacation date"). */
  period_ends_on: isoDateSchema.nullable().default(null),
  /** Terms of the year, to switch between report cards. */
  periods: z.array(assessmentRefSchema.extend({
    published: z.boolean(),
  })),
  /** `not_published` when the actor may only see published results and these are not. */
  status: z.enum([
    "draft",
    "published",
    "not_published",
    "no_class",
  ]),
  published_at: z.iso.datetime({ offset: true }).nullable(),
  show_positions: z.boolean(),
  design: reportCardDesignSchema.default(DEFAULT_REPORT_CARD_DESIGN),
  scheme: resultSchemeSchema.nullable(),
  components: z.array(resultComponentSchema),
  subjects: z.array(reportCardSubjectSchema),
  total: z.number().nullable(),
  average: z.number().nullable(),
  position: z.number().int().nullable(),
  class_size: z.number().int().nonnegative(),
  passed: z.number().int().nonnegative(),
  /** From submitted registers of the term. */
  attendance: z.object({
    attended: z.number().int().nonnegative(),
    counted: z.number().int().nonnegative(),
    rate: z.number().nullable(),
  }).nullable(),
  remarks: reportRemarksSchema,
  /** First day of the next term, when it is planned. */
  next_term_begins: isoDateSchema.nullable(),
  can_edit_remarks: z.boolean(),
  can_edit_head_remark: z.boolean(),
});
export type ReportCard = z.infer<typeof reportCardSchema>;

export const reportCardResponseSchema = apiEnvelopeSchema(reportCardSchema);

/** Every report card of one class and term, ready to print. */
export const classReportCardsWithTenantQuerySchema = classResultsWithTenantQuerySchema.extend({
  today: isoDateSchema,
});

export const classReportCardsSchema = z.object({
  class_name: z.string(),
  period_name: z.string(),
  year_name: z.string(),
  status: resultStatusSchema,
  /** False when these results are not published and the actor may not see drafts; `cards` is then empty. */
  visible: z.boolean(),
  cards: z.array(reportCardSchema),
});
export type ClassReportCards = z.infer<typeof classReportCardsSchema>;

export const classReportCardsResponseSchema = compiled(apiEnvelopeSchema(classReportCardsSchema));

/** Limits that keep a report card on one printed page. */
export const REPORT_REMARK_LIMITS = {
  conduct: 120,
  interest: 120,
  class_teacher_remark: 400,
  head_teacher_remark: 400,
} as const;

const remarkFields = {
  learner_id: uuidV7Schema,
  academic_period_id: uuidV7Schema,
  conduct: optionalTextSchema(REPORT_REMARK_LIMITS.conduct),
  interest: optionalTextSchema(REPORT_REMARK_LIMITS.interest),
  class_teacher_remark: optionalTextSchema(REPORT_REMARK_LIMITS.class_teacher_remark),
  head_teacher_remark: optionalTextSchema(REPORT_REMARK_LIMITS.head_teacher_remark),
};

export const saveReportRemarksRequestSchema = z.object({
  institution_id: uuidV7Schema,
  ...remarkFields,
});
export type SaveReportRemarksInput = z.input<typeof saveReportRemarksRequestSchema>;

export const saveReportRemarksWithTenantRequestSchema = z.object({
  ...institutionScopeSchema.shape,
  ...assessmentActorSchema.shape,
  ...remarkFields,
});

export const reportRemarksResponseSchema = apiEnvelopeSchema(reportRemarksSchema);
