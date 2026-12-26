import { z } from "zod";
import { apiEnvelopeSchema, compiled, isoDateSchema, tenantScopeSchema, uuidV7Schema } from "../common";
import { guardianRelationshipSchema } from "./guardians";
import {
  learnerListFilters,
  learnerSexSchema,
  learnerStatusSchema,
  newLearnerSchema,
  residencySchema,
} from "./learners";

/** Learners in one spreadsheet. */
export const LEARNER_IMPORT_LIMIT = 2000;
/** Learners saved together: each request saves all of its rows or none. */
export const LEARNER_IMPORT_BATCH = 50;
/** Learners in one export; narrow the filters for more. */
export const LEARNER_EXPORT_LIMIT = 5000;

/** What only the server can know about a row, or about a row next to the others. */
export const learnerImportProblemSchema = z.enum([
  /** The same person is here with this admission number: the row updates them. */
  "already_added",
  /** Someone else has it. */
  "admission_number_taken",
  "admission_number_repeated",
  "class_unavailable",
  "class_full",
  "house_unavailable",
  /** Same name and date of birth as someone in the school or higher up in the file. */
  "possible_duplicate",
]);
export type LearnerImportProblem = z.infer<typeof learnerImportProblemSchema>;

const importChoices = {
  /** Save learners who look like someone already in the school. */
  allow_duplicates: z.boolean().default(false),
  /** Enrol even when a class is full. */
  override_capacity: z.boolean().default(false),
};

/** Whether a problem keeps a row from being saved, given what the person chose. */
export function blocksImport(
  problem: LearnerImportProblem,
  choices: { allow_duplicates: boolean; override_capacity: boolean },
): boolean {
  if (problem === "already_added") return false;
  if (problem === "possible_duplicate") return !choices.allow_duplicates;
  if (problem === "class_full") return !choices.override_capacity;
  return true;
}

export const learnerImportIssueSchema = z.object({
  /** The row's own number in the request, so the page can find it again. */
  row: z.number().int().positive(),
  problem: learnerImportProblemSchema,
});
export type LearnerImportIssue = z.infer<typeof learnerImportIssueSchema>;

/** What a row can change about a learner who is already here. The admission number never changes. */
export const learnerImportChangeSchema = z.enum([
  "first_name",
  "middle_name",
  "last_name",
  "preferred_name",
  "date_of_birth",
  "sex",
  "admission_date",
  "nationality",
  "national_id",
  "religion",
  "home_language",
  "residency",
  "house",
  "previous_school",
  "exam_index_number",
  "medical_notes",
  "class",
  "guardians",
]);
export type LearnerImportChange = z.infer<typeof learnerImportChangeSchema>;

/** Cells that were empty and got a usual value: right for a new learner, not a change to a known one. */
export const learnerImportDefaultSchema = z.enum([
  "admission_date",
  "residency",
  "first_relationship",
  "second_relationship",
]);
export type LearnerImportDefault = z.infer<typeof learnerImportDefaultSchema>;

function eachRowOnce(rows: { row: number }[]): boolean {
  return new Set(rows.map(item => item.row)).size === rows.length;
}
const rowNumberSchema = z.number().int().positive().max(1_000_000);
const rowsIssue = { message: "Number each row once." };

/** Only what the check needs, so the whole file fits in one request. */
export const learnerImportCheckRowSchema = z.object({
  row: rowNumberSchema,
  first_name: z.string().trim().min(1).max(80),
  last_name: z.string().trim().min(1).max(80),
  date_of_birth: isoDateSchema.nullable(),
  admission_number: z.string().trim().toUpperCase().max(40).nullable(),
  class_group_id: uuidV7Schema.nullable(),
  house_id: uuidV7Schema.nullable(),
});
export type LearnerImportCheckRow = z.infer<typeof learnerImportCheckRowSchema>;

const checkFields = {
  institution_id: uuidV7Schema,
  rows: z.array(learnerImportCheckRowSchema).min(1).max(LEARNER_IMPORT_LIMIT).refine(eachRowOnce, rowsIssue),
};
export const checkLearnerImportRequestSchema = compiled(z.object(checkFields));
export const checkLearnerImportWithTenantRequestSchema = compiled(z.object({
  ...tenantScopeSchema.shape,
  ...checkFields,
}));

export const learnerImportCheckResponseSchema = apiEnvelopeSchema(z.object({
  issues: z.array(learnerImportIssueSchema),
}));
export type LearnerImportCheckResponse = z.infer<typeof learnerImportCheckResponseSchema>;

const fullRows = z
  .array(z.object({
    row: rowNumberSchema,
    learner: newLearnerSchema,
    defaulted: z.array(learnerImportDefaultSchema).max(learnerImportDefaultSchema.options.length).default([]),
  }))
  .min(1)
  .max(LEARNER_IMPORT_BATCH)
  .refine(eachRowOnce, rowsIssue)
  // Guardians of a file are matched by phone number and name, never by an id from the browser.
  .refine(rows => rows.every(({ learner }) => learner.guardians.every(link => link.guardian !== null)), {
    message: "Give each guardian's details.",
  });

/** Says what rows about known learners would change; saves nothing. */
const compareFields = {
  institution_id: uuidV7Schema,
  rows: fullRows,
};
export const compareLearnerImportRequestSchema = compiled(z.object(compareFields));
export const compareLearnerImportWithTenantRequestSchema = compiled(z.object({
  ...tenantScopeSchema.shape,
  ...compareFields,
}));
export const learnerImportCompareResponseSchema = apiEnvelopeSchema(z.array(z.object({
  row: rowNumberSchema,
  changes: z.array(learnerImportChangeSchema),
})));
export type LearnerImportCompareResponse = z.infer<typeof learnerImportCompareResponseSchema>;

const saveFields = {
  institution_id: uuidV7Schema,
  rows: fullRows,
  ...importChoices,
};
export const importLearnersRequestSchema = compiled(z.object(saveFields));
export type ImportLearnersInput = z.input<typeof importLearnersRequestSchema>;
/** The portal adds the tenant and the school code (for generated admission numbers). */
export const importLearnersWithTenantRequestSchema = compiled(z.object({
  ...tenantScopeSchema.shape,
  institution_code: z.string().trim().min(1).max(24),
  ...saveFields,
}));
export type ImportLearnersValues = z.output<typeof importLearnersWithTenantRequestSchema>;

export const importLearnersResponseSchema = apiEnvelopeSchema(z.object({
  created: z.number().int().nonnegative(),
  /** Rows of known learners whose details changed. */
  updated: z.array(rowNumberSchema),
  /** Rows that say what the school already has. */
  unchanged: z.array(rowNumberSchema),
}));
export type ImportLearnersResponse = z.infer<typeof importLearnersResponseSchema>;

// ── Export ──────────────────────────────────────────────────────────────────────────────────────

export const learnerExportQuerySchema = z.object(learnerListFilters);
export const learnerExportWithTenantQuerySchema = z.object({
  ...tenantScopeSchema.shape,
  ...learnerListFilters,
});

/** Health notes are never exported. */
export const learnerExportItemSchema = z.object({
  admission_number: z.string(),
  first_name: z.string(),
  middle_name: z.string().nullable(),
  last_name: z.string(),
  preferred_name: z.string().nullable(),
  date_of_birth: isoDateSchema.nullable(),
  sex: learnerSexSchema.nullable(),
  status: learnerStatusSchema,
  admission_date: isoDateSchema,
  class_name: z.string().nullable(),
  residency: residencySchema,
  house_name: z.string().nullable(),
  nationality: z.string().nullable(),
  national_id: z.string().nullable(),
  religion: z.string().nullable(),
  home_language: z.string().nullable(),
  previous_school: z.string().nullable(),
  exam_index_number: z.string().nullable(),
  guardians: z.array(z.object({
    relationship: guardianRelationshipSchema,
    title: z.string().nullable(),
    first_name: z.string(),
    last_name: z.string(),
    phone: z.string(),
    alt_phone: z.string().nullable(),
    email: z.string().nullable(),
    occupation: z.string().nullable(),
    address: z.string().nullable(),
  })),
});
export type LearnerExportItem = z.infer<typeof learnerExportItemSchema>;

export const learnerExportResponseSchema = compiled(z.object({
  data: z.array(learnerExportItemSchema),
  meta: z.object({
    total: z.number().int().nonnegative(),
  }),
}));
export type LearnerExportResponse = z.infer<typeof learnerExportResponseSchema>;
