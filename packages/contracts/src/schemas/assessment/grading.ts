import { z } from "zod";
import { apiEnvelopeSchema, institutionScopeSchema, uuidV7Schema } from "../common";
import { DEFAULT_REPORT_CARD_DESIGN, reportCardDesignSchema } from "./reportDesign";

/** Mirrors `assessment.grading_preset`. */
export const gradingPresetSchema = z.enum([
  "ghana_wassce",
  "ghana_bece",
  "ghana_standards",
  "letter",
  "gpa_4",
  "custom",
]);
export type GradingPreset = z.infer<typeof gradingPresetSchema>;

/** Mirrors `assessment.grading_scheme_status`. */
export const gradingSchemeStatusSchema = z.enum(["active", "retired"]);
export type GradingSchemeStatus = z.infer<typeof gradingSchemeStatusSchema>;

/** Mirrors `assessment.component_kind`. */
export const componentKindSchema = z.enum([
  "class_work",
  "homework",
  "project",
  "test",
  "mid_term",
  "exam",
  "practical",
  "other",
]);
export type ComponentKind = z.infer<typeof componentKindSchema>;

/** Mirrors `assessment.assessment_status`. */
export const assessmentStatusSchema = z.enum(["draft", "published"]);
export type AssessmentStatus = z.infer<typeof assessmentStatusSchema>;

/** Mirrors `assessment.mark_flag`. */
export const markFlagSchema = z.enum(["absent", "exempt", "incomplete"]);
export type MarkFlag = z.infer<typeof markFlagSchema>;

/** Mirrors `assessment.result_status`. */
export const resultStatusSchema = z.enum(["draft", "published"]);
export type ResultStatus = z.infer<typeof resultStatusSchema>;

// ---------------------------------------------------------------------------------------------
// Grade bands and schemes
// ---------------------------------------------------------------------------------------------

/** Percent with at most two decimals, 0–100. */
const percentSchema = z.number().min(0).max(100);

export const gradeBandSchema = z.object({
  min_score: percentSchema,
  max_score: percentSchema,
  grade: z.string().trim().min(1).max(12),
  grade_point: z.number().min(0).max(99).nullable(),
  remark: z.string().trim().max(60).nullable(),
  is_pass: z.boolean(),
});
export type GradeBand = z.infer<typeof gradeBandSchema>;

export const gradingSchemeSchema = z.object({
  id: uuidV7Schema,
  institution_id: uuidV7Schema,
  name: z.string(),
  preset: gradingPresetSchema,
  status: gradingSchemeStatusSchema,
  version: z.number().int().positive(),
  /** Results were published with this scheme: editing it makes a new version. */
  locked: z.boolean(),
  bands: z.array(gradeBandSchema),
});
export type GradingScheme = z.infer<typeof gradingSchemeSchema>;

export const gradingSchemeResponseSchema = apiEnvelopeSchema(gradingSchemeSchema);

/** Bands are sent highest first or in any order; the rules check gaps, overlaps and 0–100 cover. */
const schemeFields = {
  name: z.string().trim().min(2).max(80),
  preset: gradingPresetSchema.default("custom"),
  bands: z.array(gradeBandSchema).min(2).max(20),
};

export const createGradingSchemeRequestSchema = z.object({
  institution_id: uuidV7Schema,
  ...schemeFields,
});
export type CreateGradingSchemeInput = z.input<typeof createGradingSchemeRequestSchema>;

export const createGradingSchemeWithTenantRequestSchema = z.object({
  ...institutionScopeSchema.shape,
  actor_user_id: uuidV7Schema,
  ...schemeFields,
});

export const updateGradingSchemeRequestSchema = z.object({
  institution_id: uuidV7Schema,
  name: schemeFields.name,
  bands: schemeFields.bands,
});
export type UpdateGradingSchemeInput = z.input<typeof updateGradingSchemeRequestSchema>;

export const updateGradingSchemeWithTenantRequestSchema = z.object({
  ...institutionScopeSchema.shape,
  actor_user_id: uuidV7Schema,
  name: schemeFields.name,
  bands: schemeFields.bands,
});

// ---------------------------------------------------------------------------------------------
// Components (assessment structure)
// ---------------------------------------------------------------------------------------------

export const assessmentComponentSchema = z.object({
  id: uuidV7Schema,
  level_id: uuidV7Schema.nullable(),
  name: z.string(),
  kind: componentKindSchema,
  weight: z.number().int(),
  sequence: z.number().int(),
});
export type AssessmentComponent = z.infer<typeof assessmentComponentSchema>;

export const componentInputSchema = z.object({
  /** An existing component keeps its id so assessments filed under it stay attached. */
  id: uuidV7Schema.nullish().transform(value => value ?? null),
  name: z.string().trim().min(1).max(60),
  kind: componentKindSchema,
  weight: z.number().int().min(1).max(100),
});
export type ComponentInput = z.input<typeof componentInputSchema>;

const componentsFields = {
  /** `null` for the whole school; a level id for that level's own structure. */
  level_id: uuidV7Schema.nullish().transform(value => value ?? null),
  /** Empty for a level removes its override (it follows the school again). */
  components: z
    .array(componentInputSchema)
    .max(12)
    .refine(list => list.length === 0 || list.reduce((sum, item) => sum + item.weight, 0) === 100, {
      message: "The weights must add up to 100.",
    }),
};

export const saveComponentsRequestSchema = z.object({
  institution_id: uuidV7Schema,
  ...componentsFields,
});
export type SaveComponentsInput = z.input<typeof saveComponentsRequestSchema>;

export const saveComponentsWithTenantRequestSchema = z.object({
  ...institutionScopeSchema.shape,
  ...componentsFields,
});

// ---------------------------------------------------------------------------------------------
// Settings and level schemes
// ---------------------------------------------------------------------------------------------

const settingsFields = {
  default_scheme_id: uuidV7Schema.nullable(),
  /** Positions in subject and class on results and report cards. Off by default (GES guidance). */
  show_positions: z.boolean(),
};

export const DEFAULT_ASSESSMENT_SETTINGS = {
  default_scheme_id: null,
  show_positions: false,
} as const;

export const updateAssessmentSettingsRequestSchema = z.object({
  institution_id: uuidV7Schema,
  ...settingsFields,
});
export type UpdateAssessmentSettingsInput = z.infer<typeof updateAssessmentSettingsRequestSchema>;

export const updateAssessmentSettingsWithTenantRequestSchema = z.object({
  ...institutionScopeSchema.shape,
  ...settingsFields,
});

const levelSchemeFields = {
  level_id: uuidV7Schema,
  /** `null` makes the level follow the school default again. */
  scheme_id: uuidV7Schema.nullable(),
};

export const setLevelSchemeRequestSchema = z.object({
  institution_id: uuidV7Schema,
  ...levelSchemeFields,
});
export type SetLevelSchemeInput = z.infer<typeof setLevelSchemeRequestSchema>;

export const setLevelSchemeWithTenantRequestSchema = z.object({
  ...institutionScopeSchema.shape,
  ...levelSchemeFields,
});

/** Everything the Settings › Assessment tab shows, in one response. */
export const assessmentSetupSchema = z.object({
  institution_id: uuidV7Schema,
  ...settingsFields,
  report_design: reportCardDesignSchema.default(DEFAULT_REPORT_CARD_DESIGN),
  schemes: z.array(gradingSchemeSchema),
  components: z.array(assessmentComponentSchema),
  level_schemes: z.array(z.object({ level_id: uuidV7Schema, scheme_id: uuidV7Schema })),
});
export type AssessmentSetup = z.infer<typeof assessmentSetupSchema>;

export const assessmentSetupResponseSchema = apiEnvelopeSchema(assessmentSetupSchema);

export const assessmentSetupWithTenantQuerySchema = institutionScopeSchema;
