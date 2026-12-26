import { z } from "zod";
import { reportCardSchema } from "../assessment/results";
import { learnerAttendanceSchema } from "../attendance/reports";
import { billingContextSchema } from "../billing/fees";
import { learnerAccountSchema } from "../billing/payments";
import {
  apiEnvelopeSchema,
  appUrlSchema,
  emailSchema,
  institutionScopeSchema,
  isoDateSchema,
  tenantScopeSchema,
  uuidV7Schema,
} from "../common";
import { accountSessionSchema } from "../identity/account";
import { institutionSchema } from "../tenant/institutions";
import { guardianRelationshipSchema } from "./guardians";

/** Mirrors `identity.family_subject`: whose record an account is linked to. */
export const familySubjectTypeSchema = z.enum(["guardian", "learner"]);
export type FamilySubjectType = z.infer<typeof familySubjectTypeSchema>;

export const familySubjectSchema = z.object({ type: familySubjectTypeSchema, id: uuidV7Schema });
export type FamilySubject = z.infer<typeof familySubjectSchema>;

// ── Giving and removing access (staff) ──────────────────────────────────────────────────────────

export const familySubjectQuerySchema = z.object({ subject_type: familySubjectTypeSchema, subject_id: uuidV7Schema });
export const familySubjectWithTenantQuerySchema = familySubjectQuerySchema.extend(tenantScopeSchema.shape);

export const grantFamilyAccessRequestSchema = familySubjectQuerySchema.extend({ email: emailSchema });
export type GrantFamilyAccessInput = z.infer<typeof grantFamilyAccessRequestSchema>;

/** Identity: invites the address, or returns the user when it already is an active member. */
export const inviteFamilyWithSessionRequestSchema = grantFamilyAccessRequestSchema.extend({
  ...accountSessionSchema.shape,
  name: z.string().trim().min(1).max(200),
  app_url: appUrlSchema,
});

export const inviteFamilyResponseSchema = apiEnvelopeSchema(z.object({
  /** Set when the account exists and can be linked at once; otherwise an invitation was sent. */
  user_id: uuidV7Schema.nullable(),
}));

export const familySubjectStateResponseSchema = apiEnvelopeSchema(z.object({
  name: z.string(),
  user_id: uuidV7Schema.nullable(),
}));

/** Academic: links the record to an account, or unlinks it with `null`. */
export const linkFamilyAccountRequestSchema = familySubjectWithTenantQuerySchema.extend({
  user_id: uuidV7Schema.nullable(),
});

export const grantFamilyAccessResponseSchema = apiEnvelopeSchema(z.object({
  outcome: z.enum(["linked", "invited"]),
}));
export type GrantFamilyAccessResponse = z.infer<typeof grantFamilyAccessResponseSchema>;

// ── What families see ───────────────────────────────────────────────────────────────────────────

/** The user id always comes from the session, never from the browser. */
export const familyScopeSchema = tenantScopeSchema.extend({ user_id: uuidV7Schema });

export const familyLearnerSchema = z.object({
  id: uuidV7Schema,
  institution_id: uuidV7Schema,
  name: z.string(),
  admission_number: z.string(),
  class_name: z.string().nullable(),
  photo_version: z.string().nullable(),
  /** Null when the learner is looking at their own record. */
  relationship: guardianRelationshipSchema.nullable(),
  /** Only the primary contact and fee payers see fees. */
  can_see_fees: z.boolean(),
});
export type FamilyLearner = z.infer<typeof familyLearnerSchema>;

export const familyLearnerListResponseSchema = apiEnvelopeSchema(z.array(familyLearnerSchema));

export const familyOverviewQuerySchema = z.object({
  academic_period_id: uuidV7Schema.optional(),
});

export const familyOverviewWithTenantQuerySchema = institutionScopeSchema.extend({
  user_id: uuidV7Schema,
  today: isoDateSchema,
  currency: billingContextSchema.shape.currency,
  academic_period_id: uuidV7Schema.optional(),
});
export type FamilyOverviewWithTenantQuery = z.infer<typeof familyOverviewWithTenantQuerySchema>;

export const familyOverviewSchema = z.object({
  learner: familyLearnerSchema,
  /** Published results only. */
  report: reportCardSchema,
  attendance: learnerAttendanceSchema,
  account: learnerAccountSchema.nullable(),
});
export type FamilyOverview = z.infer<typeof familyOverviewSchema>;
export const familyOverviewResponseSchema = apiEnvelopeSchema(familyOverviewSchema);

/** What the browser gets: the overview plus the school, for its name, words and contact details. */
export const familyPageResponseSchema = apiEnvelopeSchema(familyOverviewSchema.extend({ institution: institutionSchema }));
export type FamilyPage = z.infer<typeof familyPageResponseSchema>["data"];
