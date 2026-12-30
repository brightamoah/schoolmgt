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
import { assessmentStatusSchema, componentKindSchema, markFlagSchema } from "./grading";

/**
 * Who is asking, as decided by the portal from the live session: people with `assessment.manage`
 * see and change every class (`all`, `actor_can_manage`); people with `assessment.view` read every
 * class (`all`); teachers only the classes they are assigned to (`assigned`). Query strings carry
 * the boolean as text.
 */
export const assessmentActorSchema = z.object({
  actor_user_id: uuidV7Schema,
  actor_scope: z.enum(["all", "assigned"]),
  actor_can_manage: z.union([
    z.boolean(),
    z.stringbool(),
  ]),
});
export type AssessmentActor = z.infer<typeof assessmentActorSchema>;

// ---------------------------------------------------------------------------------------------
// Assessments
// ---------------------------------------------------------------------------------------------

export const assessmentSummarySchema = z.object({
  id: uuidV7Schema,
  institution_id: uuidV7Schema,
  class_group_id: uuidV7Schema,
  class_name: z.string(),
  course_id: uuidV7Schema,
  course_name: z.string(),
  course_code: z.string(),
  academic_period_id: uuidV7Schema,
  period_name: z.string(),
  component_id: uuidV7Schema,
  component_name: z.string(),
  component_kind: componentKindSchema,
  component_weight: z.number().int(),
  title: z.string(),
  max_score: z.number().positive(),
  held_on: isoDateSchema.nullable(),
  status: assessmentStatusSchema,
  /** Learners with a score or flag. */
  marked: z.number().int().nonnegative(),
  /** Learners in the class during the term. */
  roster: z.number().int().nonnegative(),
  /** Mean score in percent over scored learners. */
  average_percent: z.number().nullable(),
  published_at: z.iso.datetime({ offset: true }).nullable(),
  updated_at: z.iso.datetime({ offset: true }),
});
export type AssessmentSummary = z.infer<typeof assessmentSummarySchema>;

export const assessmentListResponseSchema = apiEnvelopeSchema(z.array(assessmentSummarySchema));
export const assessmentResponseSchema = apiEnvelopeSchema(assessmentSummarySchema);

const listFilters = {
  academic_period_id: uuidV7Schema,
  class_group_id: uuidV7Schema.optional(),
  course_id: uuidV7Schema.optional(),
};

export const assessmentListQuerySchema = z.object({
  institution_id: uuidV7Schema,
  ...listFilters,
});
export type AssessmentListQuery = z.infer<typeof assessmentListQuerySchema>;

export const assessmentListWithTenantQuerySchema = z.object({
  ...institutionScopeSchema.shape,
  ...assessmentActorSchema.shape,
  ...listFilters,
});

const assessmentFields = {
  component_id: uuidV7Schema,
  title: z.string().trim().min(1).max(120),
  max_score: z.number().positive().max(1000),
  held_on: isoDateSchema.nullish().transform(value => value ?? null),
};

const newAssessmentFields = {
  class_group_id: uuidV7Schema,
  course_id: uuidV7Schema,
  academic_period_id: uuidV7Schema,
  ...assessmentFields,
  /** Set by devices, which mark an assessment before the server has it. Only together with `change`. */
  id: uuidV7Schema.optional(),
  /** Set by devices, which may send the same assessment twice. */
  change: deviceChangeSchema.optional(),
};

const changeHasId = (input: { id?: string | undefined; change?: unknown }) => Boolean(input.change) === Boolean(input.id);
const changeNeedsId = {
  message: "A change from a device and the ID it gave the assessment come together.",
  path: ["id"],
};

export const createAssessmentRequestSchema = z.object({
  institution_id: uuidV7Schema,
  ...newAssessmentFields,
}).refine(changeHasId, changeNeedsId);
export type CreateAssessmentInput = z.input<typeof createAssessmentRequestSchema>;

export const createAssessmentWithTenantRequestSchema = z.object({
  ...institutionScopeSchema.shape,
  ...assessmentActorSchema.shape,
  ...newAssessmentFields,
}).refine(changeHasId, changeNeedsId);

/** What academic-service answers to a new assessment. */
export const createdAssessmentResponseSchema = assessmentResponseSchema.extend({
  /** A device sent this assessment before: nothing was added now. */
  repeated: z.boolean(),
});

export const updateAssessmentRequestSchema = z.object({
  institution_id: uuidV7Schema,
  ...assessmentFields,
});
export type UpdateAssessmentInput = z.input<typeof updateAssessmentRequestSchema>;

export const updateAssessmentWithTenantRequestSchema = z.object({
  ...institutionScopeSchema.shape,
  ...assessmentActorSchema.shape,
  ...assessmentFields,
});

export const assessmentScopeQuerySchema = z.object({
  institution_id: uuidV7Schema,
});

export const assessmentScopeWithTenantQuerySchema = z.object({
  ...institutionScopeSchema.shape,
  ...assessmentActorSchema.shape,
});

// ---------------------------------------------------------------------------------------------
// Mark sheet
// ---------------------------------------------------------------------------------------------

export const sheetLearnerSchema = z.object({
  learner_id: uuidV7Schema,
  admission_number: z.string(),
  first_name: z.string(),
  middle_name: z.string().nullable(),
  last_name: z.string(),
  preferred_name: z.string().nullable(),
  sex: learnerSexSchema.nullable(),
  learner_status: learnerStatusSchema,
  score: z.number().nullable(),
  flag: markFlagSchema.nullable(),
  comment: z.string().nullable(),
});
export type SheetLearner = z.infer<typeof sheetLearnerSchema>;

export const markCorrectionSchema = z.object({
  learner_id: uuidV7Schema,
  from_score: z.number().nullable(),
  from_flag: markFlagSchema.nullable(),
  to_score: z.number().nullable(),
  to_flag: markFlagSchema.nullable(),
  reason: z.string(),
  corrected_by: uuidV7Schema,
  corrected_at: z.iso.datetime({ offset: true }),
});
export type MarkCorrection = z.infer<typeof markCorrectionSchema>;

export const markSheetSchema = z.object({
  assessment: assessmentSummarySchema,
  /** Send back on save. */
  version: z.number().int().positive(),
  /** Whether the actor may save marks now. */
  editable: z.boolean(),
  locked_reason: z.enum([
    "results_published",
    "year_closed",
    "class_archived",
    "not_your_class",
  ]).nullable(),
  /** Published: changing a mark needs a reason and is kept as a correction. */
  requires_reason: z.boolean(),
  learners: z.array(sheetLearnerSchema),
  corrections: z.array(markCorrectionSchema),
});
export type MarkSheet = z.infer<typeof markSheetSchema>;

export const markSheetResponseSchema = apiEnvelopeSchema(markSheetSchema);

/** What academic-service answers to a save. */
export const savedMarkSheetResponseSchema = markSheetResponseSchema.extend({
  /** A device sent this change before: nothing was saved now. */
  repeated: z.boolean(),
});

export const markInputEntrySchema = z
  .object({
    learner_id: uuidV7Schema,
    score: z.number().min(0).max(1000).nullish().transform(value => value ?? null),
    flag: markFlagSchema.nullish().transform(value => value ?? null),
    comment: optionalTextSchema(200),
  })
  .refine(value => value.score === null || value.flag === null, {
    message: "Give a score or a flag, not both.",
    path: ["flag"],
  });
export type MarkInputEntry = z.input<typeof markInputEntrySchema>;

const saveSheetFields = {
  /** The `version` that was loaded. */
  version: z.number().int().positive(),
  /** Publish the assessment; every learner on the roster must then have a score or flag. */
  publish: z.boolean().default(false),
  /** Required when a mark of a published assessment changes. */
  correction_reason: optionalTextSchema(300),
  /** A learner with neither score nor flag has their mark removed (drafts only). */
  marks: z
    .array(markInputEntrySchema)
    .max(400)
    .refine(marks => new Set(marks.map(mark => mark.learner_id)).size === marks.length, {
      message: "Mark each learner once.",
    }),
  /** Set by devices, which may send the same save twice. */
  change: deviceChangeSchema.optional(),
};

export const saveMarkSheetRequestSchema = z.object({
  institution_id: uuidV7Schema,
  ...saveSheetFields,
});
export type SaveMarkSheetInput = z.input<typeof saveMarkSheetRequestSchema>;

export const saveMarkSheetWithTenantRequestSchema = z.object({
  ...tenantScopeSchema.shape,
  ...assessmentActorSchema.shape,
  institution_id: uuidV7Schema,
  ...saveSheetFields,
});
