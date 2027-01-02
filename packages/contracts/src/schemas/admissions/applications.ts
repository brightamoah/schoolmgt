import { z } from "zod";
import {
  apiEnvelopeSchema,
  isoDateSchema,
  optionalTextSchema,
  paginatedSchema,
  paginationQuerySchema,
  tenantScopeSchema,
  uuidV7Schema,
} from "../common";
import { guardianInputSchema, guardianRelationshipSchema } from "../student/guardians";
import { learnerSexSchema, residencySchema } from "../student/learners";
import { countryCodeSchema } from "../tenant/institutions";

/** Mirrors `admissions.application_status`. */
export const applicationStatusSchema = z.enum([
  "submitted",
  "under_review",
  "waitlisted",
  "offered",
  "accepted",
  "declined",
  "rejected",
  "withdrawn",
  "enrolled",
]);
export type ApplicationStatus = z.infer<typeof applicationStatusSchema>;

/** What staff may do from each status. `enrolled` is only reached by enrolling the learner. */
const staffMoves: Record<ApplicationStatus, readonly ApplicationStatus[]> = {
  submitted: [
    "under_review",
    "waitlisted",
    "offered",
    "rejected",
    "withdrawn",
  ],
  under_review: [
    "waitlisted",
    "offered",
    "rejected",
    "withdrawn",
  ],
  waitlisted: [
    "under_review",
    "offered",
    "rejected",
    "withdrawn",
  ],
  offered: [
    "accepted",
    "declined",
    "under_review",
    "withdrawn",
  ],
  accepted: ["withdrawn"],
  declined: ["under_review"],
  rejected: ["under_review"],
  withdrawn: ["under_review"],
  enrolled: [],
};
const familyMoves: Record<ApplicationStatus, readonly ApplicationStatus[]> = {
  submitted: ["withdrawn"],
  under_review: ["withdrawn"],
  waitlisted: ["withdrawn"],
  offered: ["accepted", "declined"],
  accepted: ["withdrawn"],
  declined: [],
  rejected: [],
  withdrawn: [],
  enrolled: [],
};

export function applicationMoves(status: ApplicationStatus, by: "staff" | "family"): readonly ApplicationStatus[] {
  return (by === "staff"
    ? staffMoves
    : familyMoves)[status];
}

/** Statuses that hold a place. */
export const seatHoldingStatuses = ["offered", "accepted", "enrolled"] as const satisfies readonly ApplicationStatus[];

const applicationFields = {
  intake_id: uuidV7Schema,
  level_id: uuidV7Schema,
  first_name: z.string().trim().min(1).max(80),
  middle_name: optionalTextSchema(120),
  last_name: z.string().trim().min(1).max(80),
  date_of_birth: isoDateSchema,
  sex: learnerSexSchema.nullish().transform(value => value ?? null),
  nationality: countryCodeSchema,
  residency: residencySchema.default("day"),
  previous_school: optionalTextSchema(160),
  relationship: guardianRelationshipSchema,
  guardian: guardianInputSchema,
  message: optionalTextSchema(2000),
};

export const submitApplicationRequestSchema = z.object(applicationFields);
export type SubmitApplicationInput = z.input<typeof submitApplicationRequestSchema>;

/** The portal adds the school (looked up from the intake), its code and today's date there. */
export const submitApplicationWithTenantRequestSchema = z.object({
  ...applicationFields,
  ...tenantScopeSchema.shape,
  institution_id: uuidV7Schema,
  institution_code: z.string().trim().min(1).max(24),
  today: isoDateSchema,
  /** Null when a family applies online. */
  actor_user_id: uuidV7Schema.nullable(),
});
export type SubmitApplicationValues = z.output<typeof submitApplicationWithTenantRequestSchema>;

export const staffApplicationRequestSchema = z.object({ ...applicationFields, institution_id: uuidV7Schema });

/** 32 random bytes, base64url. */
export const applicationTokenSchema = z.string().regex(/^[\w-]{43}$/);

export const applicationReceiptSchema = z.object({
  reference: z.string(),
  token: applicationTokenSchema,
});
export const applicationReceiptResponseSchema = apiEnvelopeSchema(applicationReceiptSchema);
export type ApplicationReceiptResponse = z.infer<typeof applicationReceiptResponseSchema>;

/** Family-visible milestone entry on the tracking timeline (never carries internal staff notes). */
export const trackedApplicationEventSchema = z.object({
  id: uuidV7Schema,
  to_status: applicationStatusSchema,
  by_family: z.boolean(),
  created_at: z.iso.datetime(),
});
export type TrackedApplicationEvent = z.infer<typeof trackedApplicationEventSchema>;

/** What a family sees through their private link. */
export const trackedApplicationSchema = z.object({
  reference: z.string(),
  institution_id: uuidV7Schema,
  learner_name: z.string(),
  intake_name: z.string(),
  level_name: z.string(),
  status: applicationStatusSchema,
  offer_expires_on: isoDateSchema.nullable(),
  /** The offer can no longer be accepted online. */
  offer_expired: z.boolean(),
  decision_note: z.string().nullable(),
  submitted_at: z.iso.datetime(),
  moves: z.array(applicationStatusSchema),
  events: z.array(trackedApplicationEventSchema).default([]),
});
export type TrackedApplication = z.infer<typeof trackedApplicationSchema>;
export const trackedApplicationResponseSchema = apiEnvelopeSchema(trackedApplicationSchema);

export const trackApplicationRequestSchema = z.object({ token: applicationTokenSchema });
/** Today's date at each of the tenant's schools: the portal knows their time zones, the service the school. */
const schoolDatesFields = {
  ...tenantScopeSchema.shape,
  school_dates: z.record(uuidV7Schema, isoDateSchema),
};
export const trackApplicationWithTenantRequestSchema = trackApplicationRequestSchema.extend(schoolDatesFields);

export const respondApplicationRequestSchema = trackApplicationRequestSchema.extend({
  status: z.enum(["accepted", "declined", "withdrawn"]),
});
export const respondApplicationWithTenantRequestSchema = respondApplicationRequestSchema.extend(schoolDatesFields);

export const applicationSummarySchema = z.object({
  id: uuidV7Schema,
  institution_id: uuidV7Schema,
  reference: z.string(),
  status: applicationStatusSchema,
  first_name: z.string(),
  middle_name: z.string().nullable(),
  last_name: z.string(),
  date_of_birth: isoDateSchema,
  intake_name: z.string(),
  academic_year_id: uuidV7Schema,
  level_id: uuidV7Schema,
  level_name: z.string(),
  guardian_name: z.string(),
  guardian_phone: z.string(),
  submitted_at: z.iso.datetime(),
});
export type ApplicationSummary = z.infer<typeof applicationSummarySchema>;

export const applicationSchema = applicationSummarySchema.extend({
  source: z.enum(["online", "staff"]),
  sex: learnerSexSchema.nullable(),
  nationality: z.string().nullable(),
  residency: residencySchema,
  previous_school: z.string().nullable(),
  relationship: guardianRelationshipSchema,
  guardian_email: z.string().nullable(),
  guardian_occupation: z.string().nullable(),
  guardian_address: z.string().nullable(),
  message: z.string().nullable(),
  offer_expires_on: isoDateSchema.nullable(),
  decision_note: z.string().nullable(),
  learner_id: uuidV7Schema.nullable(),
  events: z.array(z.object({
    id: uuidV7Schema,
    from_status: applicationStatusSchema.nullable(),
    to_status: applicationStatusSchema,
    by_family: z.boolean(),
    note: z.string().nullable(),
    created_at: z.iso.datetime(),
  })),
});
export type Application = z.infer<typeof applicationSchema>;
export const applicationResponseSchema = apiEnvelopeSchema(applicationSchema);

export const applicationListQuerySchema = paginationQuerySchema.extend({
  institution_id: uuidV7Schema,
  intake_id: uuidV7Schema.optional(),
  level_id: uuidV7Schema.optional(),
  status: applicationStatusSchema.optional(),
  search: z.string().trim().max(120).optional(),
});
export const applicationListWithTenantQuerySchema = applicationListQuerySchema.extend(tenantScopeSchema.shape);
export type ApplicationListQuery = z.infer<typeof applicationListWithTenantQuerySchema>;

export const applicationListResponseSchema = paginatedSchema(applicationSummarySchema).extend({
  /** Applications per status with the same filters except the status itself. */
  counts: z.partialRecord(applicationStatusSchema, z.number().int().nonnegative()),
});
export type ApplicationListResponse = z.infer<typeof applicationListResponseSchema>;

const decisionFields = {
  institution_id: uuidV7Schema,
  status: applicationStatusSchema.exclude(["submitted", "enrolled"]),
  /** Only staff see it. */
  note: optionalTextSchema(1000),
  /** Sent to the family. */
  message: optionalTextSchema(1000),
  offer_expires_on: isoDateSchema.nullish().transform(value => value ?? null),
  /** Offer a place although the level is full. */
  override_seats: z.boolean().default(false),
};
export const decideApplicationRequestSchema = z.object(decisionFields);
export type DecideApplicationInput = z.input<typeof decideApplicationRequestSchema>;
const actorFields = { ...tenantScopeSchema.shape, actor_user_id: uuidV7Schema, today: isoDateSchema };
export const decideApplicationWithTenantRequestSchema = z.object({
  ...decisionFields,
  ...actorFields,
});
export type DecideApplicationValues = z.output<typeof decideApplicationWithTenantRequestSchema>;

/** `token` is a fresh private link for the email to the family; the portal never sends it to the browser. */
export const decidedApplicationResponseSchema = apiEnvelopeSchema(
  z.object({ application: applicationSchema, token: applicationTokenSchema }),
);

const enrolFields = {
  institution_id: uuidV7Schema,
  admission_date: isoDateSchema,
  residency: residencySchema,
  /** Use this guardian record (a sibling's parent) instead of creating one. */
  guardian_id: uuidV7Schema.nullish().transform(value => value ?? null),
  class_group_id: uuidV7Schema.nullish().transform(value => value ?? null),
  override_capacity: z.boolean().default(false),
};
export const enrolApplicationRequestSchema = z.object(enrolFields);
export const enrolApplicationWithTenantRequestSchema = z.object({
  ...enrolFields,
  ...actorFields,
  institution_code: z.string().trim().min(1).max(24),
});
export type EnrolApplicationValues = z.output<typeof enrolApplicationWithTenantRequestSchema>;
