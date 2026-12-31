import { z } from "zod";
import {
  apiEnvelopeSchema,
  emailSchema,
  optionalTextSchema,
  tenantScopeSchema,
  uuidV7Schema,
} from "../common";
import { actorChangeFields, optionalChangeField } from "../system/deviceChange";
import { DEFAULT_PHONE_COUNTRY, normalisePhoneNumber } from "./phone";

/** Mirrors `student.guardian_relationship`. */
export const guardianRelationshipSchema = z.enum([
  "mother",
  "father",
  "guardian",
  "grandparent",
  "sibling",
  "aunt_uncle",
  "sponsor",
  "other",
]);
export type GuardianRelationship = z.infer<typeof guardianRelationshipSchema>;

export const guardianSchema = z.object({
  id: uuidV7Schema,
  title: z.string().nullable(),
  first_name: z.string().min(1),
  last_name: z.string().min(1),
  phone: z.string().min(1),
  alt_phone: z.string().nullable(),
  email: z.string().nullable(),
  occupation: z.string().nullable(),
  address: z.string().nullable(),
  preferred_language: z.string().nullable(),
  has_portal_access: z.boolean(),
});

export type Guardian = z.infer<typeof guardianSchema>;

/** A guardian as seen from one learner: the person plus what they may do for that learner. */
export const learnerGuardianSchema = z.object({
  guardian: guardianSchema,
  relationship: guardianRelationshipSchema,
  is_primary: z.boolean(),
  is_emergency_contact: z.boolean(),
  is_fee_payer: z.boolean(),
  can_pick_up: z.boolean(),
  lives_with: z.boolean(),
});

export type LearnerGuardian = z.infer<typeof learnerGuardianSchema>;

/** Everything an edit of a guardian can change, in one flat record: the person and what they are to this learner. */
export const guardianDetailsSchema = guardianSchema
  .omit({ id: true, has_portal_access: true })
  .extend(learnerGuardianSchema.omit({ guardian: true }).shape);
export type GuardianDetails = z.infer<typeof guardianDetailsSchema>;
export const GUARDIAN_DETAILS = guardianDetailsSchema.keyof().options;

export function guardianDetails({ guardian, ...link }: LearnerGuardian): GuardianDetails {
  const all = {
    ...guardian,
    ...link,
  };
  return Object.fromEntries(GUARDIAN_DETAILS.map(field => [field, all[field]])) as GuardianDetails;
}

/** An existing guardian found by phone, with the learners they already look after (siblings). */
export const guardianMatchSchema = guardianSchema.extend({
  learners: z.array(z.object({
    id: uuidV7Schema,
    name: z.string(),
    admission_number: z.string(),
  })),
});

export type GuardianMatch = z.infer<typeof guardianMatchSchema>;

export const guardianMatchListResponseSchema = apiEnvelopeSchema(z.array(guardianMatchSchema));
export type GuardianMatchListResponse = z.infer<typeof guardianMatchListResponseSchema>;

const phoneCountrySchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/)
  .nullish()
  .transform(value => value ?? DEFAULT_PHONE_COUNTRY);

const phoneIssue = "Enter a valid phone number, for example 024 123 4567 or +233 24 123 4567.";

/**
 * A guardian's details as typed. `phone_country` (the school's country) decides how local numbers
 * such as `024 123 4567` are read; both phones come out in E.164.
 */
export const guardianInputSchema = z
  .object({
    title: optionalTextSchema(20),
    first_name: z.string().trim().min(1).max(80),
    last_name: z.string().trim().min(1).max(80),
    phone: z.string().trim().min(1).max(32),
    alt_phone: optionalTextSchema(32),
    email: emailSchema.nullish().or(z.literal("")).transform(value => value || null),
    occupation: optionalTextSchema(80),
    address: optionalTextSchema(240),
    preferred_language: optionalTextSchema(40),
    phone_country: phoneCountrySchema,
  })
  .transform((value, ctx) => {
    const phone = normalisePhoneNumber(value.phone, value.phone_country);
    const altPhone = value.alt_phone
      ? normalisePhoneNumber(value.alt_phone, value.phone_country)
      : null;

    if (!phone) {
      ctx.issues.push({
        code: "custom",
        message: phoneIssue,
        path: ["phone"],
        input: value.phone,
      });
    }
    if (value.alt_phone && !altPhone) {
      ctx.issues.push({
        code: "custom",
        message: phoneIssue,
        path: ["alt_phone"],
        input: value.alt_phone,
      });
    }
    if (!phone || (value.alt_phone && !altPhone)) return z.NEVER;

    const { phone_country: _country, ...rest } = value;
    return { ...rest, phone, alt_phone: altPhone };
  });

export type GuardianInput = z.input<typeof guardianInputSchema>;
export type GuardianValues = z.output<typeof guardianInputSchema>;

const linkFlags = {
  relationship: guardianRelationshipSchema,
  is_primary: z.boolean().default(false),
  is_emergency_contact: z.boolean().default(false),
  is_fee_payer: z.boolean().default(false),
  can_pick_up: z.boolean().default(true),
  lives_with: z.boolean().default(false),
};

function existingOrNew(value: { guardian_id: string | null; guardian: unknown }): boolean {
  return Boolean(value.guardian_id) !== Boolean(value.guardian);
}

const existingOrNewIssue = {
  message: "Choose an existing guardian or enter a new one.",
  path: ["guardian"],
};

/** Links a guardian to a learner: an existing guardian (`guardian_id`) or a new one (`guardian`). */
export const guardianLinkInputSchema = z
  .object({
    guardian_id: uuidV7Schema.nullish().transform(value => value ?? null),
    guardian: guardianInputSchema.nullish().transform(value => value ?? null),
    ...linkFlags,
  })
  .refine(existingOrNew, existingOrNewIssue);

export type GuardianLinkInput = z.input<typeof guardianLinkInputSchema>;
export type GuardianLinkValues = z.output<typeof guardianLinkInputSchema>;

const newLinkFields = {
  guardian_id: uuidV7Schema.nullish().transform(value => value ?? null),
  guardian: guardianInputSchema.nullish().transform(value => value ?? null),
  ...linkFlags,
};
export const addLearnerGuardianRequestSchema = z
  .object({
    ...newLinkFields,
    ...optionalChangeField,
  })
  .refine(existingOrNew, existingOrNewIssue);
export const addLearnerGuardianWithTenantRequestSchema = z
  .object({
    ...tenantScopeSchema.shape,
    ...newLinkFields,
    ...actorChangeFields,
  })
  .refine(existingOrNew, existingOrNewIssue);

/** Changes the link and, when `guardian` is sent, the guardian's own details (shared by siblings). */
const editLinkFields = {
  ...linkFlags,
  guardian: guardianInputSchema.nullish().transform(value => value ?? null),
  /** How they were when the edit started. Refused with `GUARDIAN_CHANGED` when that is no longer so. */
  base: guardianDetailsSchema.optional(),
};
export const updateLearnerGuardianRequestSchema = z.object({
  ...editLinkFields,
  ...optionalChangeField,
});
export const updateLearnerGuardianWithTenantRequestSchema = z.object({
  ...tenantScopeSchema.shape,
  ...editLinkFields,
  ...actorChangeFields,
});

export const learnerGuardianParamsSchema = z.object({
  id: uuidV7Schema,
  guardian_id: uuidV7Schema,
});

/** Finds guardians by phone so siblings share one record. */
export const guardianLookupRequestQuerySchema = z
  .object({
    phone: z.string().trim().min(6).max(32),
    phone_country: phoneCountrySchema,
  })
  .transform((value, ctx) => {
    const phone = normalisePhoneNumber(value.phone, value.phone_country);
    if (!phone) {
      ctx.issues.push({
        code: "custom",
        message: phoneIssue,
        path: ["phone"],
        input: value.phone,
      });
      return z.NEVER;
    }
    return { phone };
  });

export const guardianLookupQuerySchema = z.object({
  ...tenantScopeSchema.shape,
  phone: z.string().regex(/^\+[1-9]\d{7,14}$/),
});
