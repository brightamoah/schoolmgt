import { z } from "zod";
import {
  apiEnvelopeSchema,
  isoDateSchema,
  optionalTextSchema,
  tenantScopeSchema,
  uuidV7Schema,
} from "../common";
import { actorChangeFields, optionalChangeField } from "../system/deviceChange";

/** Mirrors `student.enrolment_status`. `moved` closes a row when the learner changes class mid-year. */
export const enrolmentStatusSchema = z.enum([
  "active",
  "completed",
  "promoted",
  "repeated",
  "moved",
  "transferred",
  "withdrawn",
]);
export type EnrolmentStatus = z.infer<typeof enrolmentStatusSchema>;

/** Statuses a person may choose when ending an enrolment (`moved` is set by a class move). */
export const enrolmentEndStatusSchema = enrolmentStatusSchema.exclude(["active", "moved"]);
export type EnrolmentEndStatus = z.infer<typeof enrolmentEndStatusSchema>;

export const enrolmentSchema = z.object({
  id: uuidV7Schema,
  learner_id: uuidV7Schema,
  academic_year_id: uuidV7Schema,
  academic_year_name: z.string(),
  class_group_id: uuidV7Schema,
  class_name: z.string(),
  education_level_id: uuidV7Schema.nullable(),
  level_name: z.string().nullable(),
  programme_id: uuidV7Schema.nullable(),
  programme_name: z.string().nullable(),
  status: enrolmentStatusSchema,
  enrolled_on: isoDateSchema,
  left_on: isoDateSchema.nullable(),
  reason: z.string().nullable(),
});

export type Enrolment = z.infer<typeof enrolmentSchema>;

export const enrolmentResponseSchema = apiEnvelopeSchema(enrolmentSchema);

const optionalDate = isoDateSchema.nullish().transform(value => value ?? null);
const optionalId = uuidV7Schema.nullish().transform(value => value ?? null);

const enrolFields = {
  class_group_id: uuidV7Schema,
  /** SHS elective or college programme; defaults to the class's programme. */
  programme_id: optionalId,
  /** Defaults to today. */
  enrolled_on: optionalDate,
  /** Enrol even when the class is full. Needs `learners.manage`. */
  override_capacity: z.boolean().default(false),
};

/** Places a learner in a class for the class's academic year. */
export const enrolLearnerRequestSchema = z.object({
  ...enrolFields,
  ...optionalChangeField,
});
export type EnrolLearnerInput = z.input<typeof enrolLearnerRequestSchema>;
export const enrolLearnerWithTenantRequestSchema = z.object({
  ...tenantScopeSchema.shape,
  ...enrolFields,
  ...actorChangeFields,
});

const moveFields = {
  class_group_id: uuidV7Schema,
  moved_on: optionalDate,
  reason: optionalTextSchema(500),
  override_capacity: z.boolean().default(false),
};

/** Moves a learner to another class of the same year: closes the row as `moved` and opens a new one. */
export const moveEnrolmentRequestSchema = z.object({
  ...moveFields,
  ...optionalChangeField,
});
export const moveEnrolmentWithTenantRequestSchema = z.object({
  ...tenantScopeSchema.shape,
  ...moveFields,
  ...actorChangeFields,
});

const endFields = {
  status: enrolmentEndStatusSchema,
  left_on: optionalDate,
  reason: optionalTextSchema(500),
};

export const endEnrolmentRequestSchema = z.object({
  ...endFields,
  ...optionalChangeField,
});
export const endEnrolmentWithTenantRequestSchema = z.object({
  ...tenantScopeSchema.shape,
  ...endFields,
  ...actorChangeFields,
});

export const enrolmentParamsSchema = z.object({
  id: uuidV7Schema,
  enrolment_id: uuidV7Schema,
});

const bulkEnrolFields = {
  institution_id: uuidV7Schema,
  class_group_id: uuidV7Schema,
  learner_ids: z
    .array(uuidV7Schema)
    .min(1)
    .max(200)
    .refine(ids => new Set(ids).size === ids.length, { message: "Choose each learner once." }),
  enrolled_on: optionalDate,
  override_capacity: z.boolean().default(false),
};

/** Enrols several learners into one class at once (all or nothing). */
export const bulkEnrolRequestSchema = z.object(bulkEnrolFields);
export const bulkEnrolWithTenantRequestSchema = z.object({
  ...tenantScopeSchema.shape,
  ...bulkEnrolFields,
});
