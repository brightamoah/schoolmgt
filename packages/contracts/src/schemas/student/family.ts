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
import { invitationRefusalSchema } from "../identity/people";
import { institutionSchema } from "../tenant/institutions";
import { guardianRelationshipSchema } from "./guardians";
import { INVITABLE_LIMIT } from "./invitable";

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
  institution_ids: z.array(uuidV7Schema),
  app_url: appUrlSchema,
});

export const inviteFamilyResponseSchema = apiEnvelopeSchema(z.object({
  /** Set when the account exists and can be linked at once; otherwise an invitation was sent. */
  user_id: uuidV7Schema.nullable(),
}));

export const familySubjectStateResponseSchema = apiEnvelopeSchema(z.object({
  name: z.string(),
  user_id: uuidV7Schema.nullable(),
  /** The schools of the learner, or of the learners this guardian looks after. */
  institution_ids: z.array(uuidV7Schema),
}));

const guardianIdsSchema = z.array(uuidV7Schema).min(1).max(INVITABLE_LIMIT).transform(ids => [
  ...new Set(ids),
]);

/** Invites many guardians together, each at the email address on their record. */
export const inviteGuardiansRequestSchema = z.object({
  institution_id: uuidV7Schema,
  guardian_ids: guardianIdsSchema,
});

/** Academic: the names and addresses behind these guardians. */
export const guardianContactsRequestSchema = tenantScopeSchema.extend({ guardian_ids: guardianIdsSchema });
export const guardianContactsResponseSchema = apiEnvelopeSchema(z.array(z.object({
  id: uuidV7Schema,
  name: z.string(),
  email: z.string().nullable(),
  user_id: uuidV7Schema.nullable(),
  institution_ids: z.array(uuidV7Schema),
})));

export const inviteGuardiansWithSessionRequestSchema = z.object({
  ...accountSessionSchema.shape,
  app_url: appUrlSchema,
  items: z.array(z.object({
    subject_id: uuidV7Schema,
    name: z.string().trim().min(1).max(200),
    email: emailSchema,
    institution_ids: z.array(uuidV7Schema),
  })).min(1).max(INVITABLE_LIMIT),
});
const guardianRefusalsSchema = z.array(z.object({
  subject_id: uuidV7Schema,
  name: z.string(),
  code: invitationRefusalSchema,
}));
export const inviteGuardiansIdentityResponseSchema = apiEnvelopeSchema(z.object({
  invited: z.number().int().nonnegative(),
  /** People who have an account here already and only need to be linked. */
  linked: z.array(z.object({ subject_id: uuidV7Schema, user_id: uuidV7Schema })),
  refused: guardianRefusalsSchema,
}));
export const inviteGuardiansResponseSchema = apiEnvelopeSchema(z.object({
  invited: z.number().int().nonnegative(),
  linked: z.number().int().nonnegative(),
  refused: guardianRefusalsSchema,
}));
export type InviteGuardiansResponse = z.infer<typeof inviteGuardiansResponseSchema>;

export const linkGuardianAccountsRequestSchema = tenantScopeSchema.extend({
  items: z.array(z.object({ subject_id: uuidV7Schema, user_id: uuidV7Schema })).min(1).max(INVITABLE_LIMIT),
});

/** Academic: a wrong address was corrected on the invitation, so the guardian's record follows. */
export const correctGuardianEmailRequestSchema = tenantScopeSchema.extend({
  guardian_id: uuidV7Schema,
  from: emailSchema,
  to: emailSchema,
});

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
