import type { enrolmentEndStatusSchema } from "./enrolments";
import { z } from "zod";
import {
  apiEnvelopeSchema,
  compiled,
  institutionScopeSchema,
  isoDateSchema,
  optionalTextSchema,
  paginatedSchema,
  paginationQuerySchema,
  tenantScopeSchema,
  uuidV7Schema,
} from "../common";
import { actorChangeFields, deviceChangeSchema, optionalChangeField } from "../system/deviceChange";
import { countryCodeSchema } from "../tenant/institutions";
import { enrolmentSchema } from "./enrolments";
import { guardianLinkInputSchema, guardianRelationshipSchema, learnerGuardianSchema } from "./guardians";

/** Mirrors `student.learner_sex`. */
export const learnerSexSchema = z.enum(["female", "male"]);
export type LearnerSex = z.infer<typeof learnerSexSchema>;

/** Mirrors `student.learner_status`. */
export const learnerStatusSchema = z.enum([
  "active",
  "suspended",
  "graduated",
  "transferred",
  "withdrawn",
  "deceased",
]);
export type LearnerStatus = z.infer<typeof learnerStatusSchema>;

/** Statuses that mean the learner has left the school; they close the active enrolment. */
export const leavingLearnerStatuses = [
  "graduated",
  "transferred",
  "withdrawn",
  "deceased",
] as const satisfies readonly LearnerStatus[];

export function isLeavingStatus(status: LearnerStatus): boolean {
  return (leavingLearnerStatuses as readonly LearnerStatus[]).includes(status);
}

/** How the active enrolment is closed when a learner leaves. */
export function enrolmentStatusForLeaving(status: LearnerStatus): z.infer<typeof enrolmentEndStatusSchema> | null {
  switch (status) {
    case "graduated":
      return "completed";
    case "transferred":
      return "transferred";
    case "withdrawn":
    case "deceased":
      return "withdrawn";
    default:
      return null;
  }
}

/** Mirrors `student.residency`. */
export const residencySchema = z.enum(["day", "boarding"]);
export type Residency = z.infer<typeof residencySchema>;

/** The learner's current class, shown in lists. */
export const currentEnrolmentSchema = z.object({
  id: uuidV7Schema,
  academic_year_id: uuidV7Schema,
  class_group_id: uuidV7Schema,
  class_name: z.string(),
  education_level_id: uuidV7Schema.nullable(),
  level_name: z.string().nullable(),
});

export type CurrentEnrolment = z.infer<typeof currentEnrolmentSchema>;

const learnerCore = {
  id: uuidV7Schema,
  institution_id: uuidV7Schema,
  admission_number: z.string().min(1),
  first_name: z.string().min(1),
  middle_name: z.string().nullable(),
  last_name: z.string().min(1),
  preferred_name: z.string().nullable(),
  date_of_birth: isoDateSchema.nullable(),
  sex: learnerSexSchema.nullable(),
  status: learnerStatusSchema,
  residency: residencySchema,
  house_id: uuidV7Schema.nullable(),
  /** Changes with every new photo; null when there is none. The photo has its own protected address. */
  photo_version: z.string().nullable(),
  current_enrolment: currentEnrolmentSchema.nullable(),
};

export const learnerListItemSchema = z.object({
  ...learnerCore,
  primary_guardian: z
    .object({
      name: z.string(),
      phone: z.string(),
      relationship: guardianRelationshipSchema,
    })
    .nullable(),
});

export type LearnerListItem = z.infer<typeof learnerListItemSchema>;

export const learnerListResponseSchema = compiled(paginatedSchema(learnerListItemSchema));
export type LearnerListResponse = z.infer<typeof learnerListResponseSchema>;

/** Health details: only sent to people with `learners.manage`. */
export const learnerHealthSchema = z.object({
  medical_notes: z.string().nullable(),
  special_needs: z.string().nullable(),
});

export const learnerSchema = z.object({
  ...learnerCore,
  status_reason: z.string().nullable(),
  admission_date: isoDateSchema,
  left_on: isoDateSchema.nullable(),
  nationality: z.string().nullable(),
  national_id: z.string().nullable(),
  religion: z.string().nullable(),
  home_language: z.string().nullable(),
  previous_school: z.string().nullable(),
  exam_index_number: z.string().nullable(),
  has_portal_access: z.boolean(),
  health: learnerHealthSchema.optional(),
  /** Goes up with every change of the details; an edit sends the one it started from. */
  version: z.number().int().positive(),
  created_at: z.iso.datetime(),
  guardians: z.array(learnerGuardianSchema),
  enrolments: z.array(enrolmentSchema),
});

export type Learner = z.infer<typeof learnerSchema>;

export const learnerResponseSchema = apiEnvelopeSchema(learnerSchema);
export type LearnerResponse = z.infer<typeof learnerResponseSchema>;

/** `repeated`: a device had already sent this change, so nothing was saved again. */
export const savedLearnerResponseSchema = learnerResponseSchema.extend({
  repeated: z.boolean(),
});

const optionalDate = isoDateSchema.nullish().transform(value => value ?? null);

const learnerFields = {
  first_name: z.string().trim().min(1).max(80),
  middle_name: optionalTextSchema(120),
  last_name: z.string().trim().min(1).max(80),
  preferred_name: optionalTextSchema(80),
  date_of_birth: optionalDate,
  sex: learnerSexSchema.nullish().transform(value => value ?? null),
  admission_date: isoDateSchema,
  nationality: countryCodeSchema,
  national_id: optionalTextSchema(40),
  religion: optionalTextSchema(60),
  home_language: optionalTextSchema(60),
  residency: residencySchema.default("day"),
  house_id: uuidV7Schema.nullish().transform(value => value ?? null),
  previous_school: optionalTextSchema(160),
  exam_index_number: optionalTextSchema(40),
  medical_notes: optionalTextSchema(2000),
  special_needs: optionalTextSchema(2000),
};

/** Admission numbers: letters, digits, `/`, `-`, `.`; stored upper-case. */
const admissionNumberSchema = z
  .string()
  .trim()
  .toUpperCase()
  .pipe(z.string().regex(/^[A-Z0-9][A-Z0-9/._-]{0,39}$/, "Use up to 40 letters, digits, slashes, dots or dashes."));

function birthBeforeAdmission(value: { date_of_birth: string | null; admission_date: string }): boolean {
  return value.date_of_birth === null || value.date_of_birth < value.admission_date;
}

const birthIssue = {
  message: "The date of birth must be before the admission date.",
  path: ["date_of_birth"],
};

const initialEnrolmentSchema = z.object({
  class_group_id: uuidV7Schema,
  programme_id: uuidV7Schema.nullish().transform(value => value ?? null),
  override_capacity: z.boolean().default(false),
});

const createFields = {
  ...learnerFields,
  /** Leave blank to generate `<school code>/<year>/<number>`. */
  admission_number: admissionNumberSchema.nullish().or(z.literal("")).transform(value => value || null),
  guardians: z.array(guardianLinkInputSchema).max(6).default([]),
  enrolment: initialEnrolmentSchema.nullish().transform(value => value ?? null),
};

function onePrimary(value: { guardians: { is_primary: boolean }[] }): boolean {
  return value.guardians.filter(link => link.is_primary).length <= 1;
}

const primaryIssue = {
  message: "Choose one primary contact.",
  path: ["guardians"],
};

/** Sent by a device: the learner's ID is made there, so the change can arrive late and more than once. */
const deviceFields = {
  id: uuidV7Schema.optional(),
  change: deviceChangeSchema.optional(),
};

function changeHasId(value: { id?: string | undefined; change?: unknown }): boolean {
  return !value.change || Boolean(value.id);
}

const changeIssue = {
  message: "A change from a device needs the ID of the learner.",
  path: ["id"],
};

export const createLearnerRequestSchema = z
  .object({
    institution_id: uuidV7Schema,
    ...deviceFields,
    ...createFields,
  })
  .refine(changeHasId, changeIssue)
  .refine(birthBeforeAdmission, birthIssue)
  .refine(onePrimary, primaryIssue);

export type CreateLearnerInput = z.input<typeof createLearnerRequestSchema>;

/** A learner's details on their own, by the same rules as the form (spreadsheet import). */
export const newLearnerSchema = z
  .object(createFields)
  .refine(birthBeforeAdmission, birthIssue)
  .refine(onePrimary, primaryIssue);

export type NewLearnerInput = z.input<typeof newLearnerSchema>;
export type NewLearner = z.output<typeof newLearnerSchema>;

/** The portal adds the tenant and the school code (for generated admission numbers). */
export const createLearnerWithTenantRequestSchema = z
  .object({
    ...tenantScopeSchema.shape,
    institution_id: uuidV7Schema,
    institution_code: z.string().trim().min(1).max(24),
    actor_user_id: uuidV7Schema,
    ...deviceFields,
    ...createFields,
  })
  .refine(changeHasId, changeIssue)
  .refine(birthBeforeAdmission, birthIssue)
  .refine(onePrimary, primaryIssue);

/** Left out means unchanged: health notes are never on a device, so an edit made there cannot blank them. */
const keptTextSchema = z
  .string()
  .trim()
  .max(2000)
  .nullish()
  .transform(value => (value === undefined
    ? undefined
    : value || null));

const updateFields = {
  ...learnerFields,
  medical_notes: keptTextSchema,
  special_needs: keptTextSchema,
  admission_number: admissionNumberSchema,
  /** The version the edit started from. A newer one on the server refuses it with `LEARNER_CHANGED`. */
  version: z.number().int().positive().optional(),
  change: deviceChangeSchema.optional(),
};

export const updateLearnerRequestSchema = z.object(updateFields).refine(birthBeforeAdmission, birthIssue);
export type UpdateLearnerInput = z.input<typeof updateLearnerRequestSchema>;
export const updateLearnerWithTenantRequestSchema = z
  .object({
    ...tenantScopeSchema.shape,
    actor_user_id: uuidV7Schema,
    ...updateFields,
  })
  .refine(birthBeforeAdmission, birthIssue);

const statusFields = {
  status: learnerStatusSchema,
  /** Date the change takes effect; defaults to today. Used as the leaving date. */
  effective_on: optionalDate,
  reason: optionalTextSchema(500),
};

export const changeLearnerStatusRequestSchema = z.object({
  ...statusFields,
  ...optionalChangeField,
});
export const changeLearnerStatusWithTenantRequestSchema = z.object({
  ...tenantScopeSchema.shape,
  ...statusFields,
  ...actorChangeFields,
});

/** A status, or everyone at the school now: active and suspended learners. */
export const learnerStatusFilterSchema = z.enum([...learnerStatusSchema.options, "current"]);
export type LearnerStatusFilter = z.infer<typeof learnerStatusFilterSchema>;
export const learnerSexFilterSchema = z.enum([...learnerSexSchema.options, "unknown"]);
export type LearnerSexFilter = z.infer<typeof learnerSexFilterSchema>;

export const learnerListFilters = {
  institution_id: uuidV7Schema,
  search: z.string().trim().max(80).optional().transform(value => value || undefined),
  status: learnerStatusFilterSchema.optional(),
  sex: learnerSexFilterSchema.optional(),
  house_id: uuidV7Schema.optional(),
  academic_year_id: uuidV7Schema.optional(),
  /** `none`: enrolled in a class without a level. */
  level_id: uuidV7Schema.or(z.literal("none")).optional(),
  class_group_id: uuidV7Schema.optional(),
  /** Learners without an active enrolment in this year (the enrol picker). */
  not_enrolled_in_year_id: uuidV7Schema.optional(),
};

/** Browser query string for the learner list. */
export const learnerListRequestQuerySchema = paginationQuerySchema.extend(learnerListFilters);
export type LearnerListQuery = z.input<typeof learnerListRequestQuerySchema>;
export const learnerListQuerySchema = paginationQuerySchema.extend({
  ...tenantScopeSchema.shape,
  ...learnerListFilters,
});

/** `include_health` is set by the portal from the caller's permissions, never by the browser. */
export const learnerDetailQuerySchema = tenantScopeSchema.extend({
  include_health: z.stringbool().default(false),
});

// ── Class roster ────────────────────────────────────────────────────────────────────────────────

export const rosterEntrySchema = z.object({
  enrolment_id: uuidV7Schema,
  learner_id: uuidV7Schema,
  admission_number: z.string(),
  first_name: z.string(),
  middle_name: z.string().nullable(),
  last_name: z.string(),
  preferred_name: z.string().nullable(),
  sex: learnerSexSchema.nullable(),
  status: learnerStatusSchema,
  photo_version: z.string().nullable(),
  enrolled_on: isoDateSchema,
});

export type RosterEntry = z.infer<typeof rosterEntrySchema>;

export const classRosterSchema = z.object({
  class_group_id: uuidV7Schema,
  academic_year_id: uuidV7Schema,
  capacity: z.number().int().nullable(),
  year_closed: z.boolean(),
  learners: z.array(rosterEntrySchema),
});

export type ClassRoster = z.infer<typeof classRosterSchema>;

export const classRosterResponseSchema = apiEnvelopeSchema(classRosterSchema);
export type ClassRosterResponse = z.infer<typeof classRosterResponseSchema>;

/** Browser query for a class roster. */
export const classRosterRequestQuerySchema = z.object({
  institution_id: uuidV7Schema,
  class_group_id: uuidV7Schema,
});

export const classRosterQuerySchema = institutionScopeSchema.extend({
  class_group_id: uuidV7Schema,
});

// ── Counts (dashboard) ──────────────────────────────────────────────────────────────────────────

export const learnerCountsSchema = z.object({
  active: z.number().int().nonnegative(),
  enrolled: z.number().int().nonnegative(),
});

export type LearnerCounts = z.infer<typeof learnerCountsSchema>;

export const learnerCountsResponseSchema = apiEnvelopeSchema(learnerCountsSchema);
export type LearnerCountsResponse = z.infer<typeof learnerCountsResponseSchema>;
