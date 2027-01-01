import { z } from "zod";
import { MAX_NEW_ITEMS } from "../academic/drafts";
import {
  apiEnvelopeSchema,
  appUrlSchema,
  birthDateSchema,
  emailSchema,
  isoDateSchema,
  paginatedSchema,
  paginationQuerySchema,
  passwordSchema,
  tenantScopeSchema,
  uuidV7Schema,
} from "../common";
import { accountSessionSchema } from "./account";
import { membershipRoleSchema } from "./membership";
import { assignableRoleSchema } from "./permissions";

/** Mirrors `identity.membership_status`. */
export const membershipStatusSchema = z.enum(["invited", "active", "disabled"]);
export type MembershipStatus = z.infer<typeof membershipStatusSchema>;

// ── Members ─────────────────────────────────────────────────────────────────────────────────────

/** Schools of a member. Left empty, a tenant with one school fills it in itself. */
export const memberSchoolsSchema = z.array(uuidV7Schema).max(200);

/** A custom role held by a member. */
export const memberCustomRoleSchema = z.object({
  id: uuidV7Schema,
  name: z.string(),
  /** The schools it counts in; empty for all the schools of this person. */
  institution_ids: z.array(uuidV7Schema),
});
export type MemberCustomRole = z.infer<typeof memberCustomRoleSchema>;

export const memberSchema = z.object({
  user_id: uuidV7Schema,
  name: z.string().min(1),
  email: z.email(),
  role: membershipRoleSchema,
  custom_roles: z.array(memberCustomRoleSchema),
  /** Tenant administrators have every school, whatever is listed. */
  institution_ids: z.array(uuidV7Schema),
  status: membershipStatusSchema,
  email_verified: z.boolean(),
  last_login_at: z.iso.datetime().nullable(),
  joined_at: z.iso.datetime(),
  date_of_birth: isoDateSchema.nullable(),
});

export type Member = z.infer<typeof memberSchema>;

export const memberListResponseSchema = paginatedSchema(memberSchema);
export type MemberListResponse = z.infer<typeof memberListResponseSchema>;

/** `staff` = every role except guardian, learner and integration. */
export const memberGroupSchema = z.enum([
  "all",
  "staff",
  "guardians",
  "learners",
]);
export type MemberGroup = z.infer<typeof memberGroupSchema>;

export const memberListQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().max(120).optional(),
  group: memberGroupSchema.default("all"),
  status: membershipStatusSchema.optional(),
});

export type MemberListQuery = z.infer<typeof memberListQuerySchema>;

/** The actor is resolved from the live session, never from a user id the caller supplies. */
export const memberListWithSessionQuerySchema = memberListQuerySchema.extend(accountSessionSchema.shape);

export const memberParamsSchema = z.object({
  user_id: uuidV7Schema,
});

const MEMBER_CHANGES = new Set([
  "role",
  "status",
  "institution_ids",
  "date_of_birth",
]);

export const updateMemberRequestSchema = z
  .object({
    role: assignableRoleSchema.optional(),
    status: z.enum(["active", "disabled"]).optional(),
    institution_ids: memberSchoolsSchema.optional(),
    date_of_birth: birthDateSchema.nullable().optional(),
  })
  .refine(value => Object.entries(value).some(([key, item]) => MEMBER_CHANGES.has(key) && item !== undefined), {
    message: "Change the role, the status, the schools or the date of birth.",
  });

export type UpdateMemberRequest = z.infer<typeof updateMemberRequestSchema>;

export const updateMemberWithSessionRequestSchema = z
  .object({
    ...accountSessionSchema.shape,
    role: assignableRoleSchema.optional(),
    status: z.enum(["active", "disabled"]).optional(),
    institution_ids: memberSchoolsSchema.optional(),
    date_of_birth: birthDateSchema.nullable().optional(),
  })
  .refine(value => Object.entries(value).some(([key, item]) => MEMBER_CHANGES.has(key) && item !== undefined), {
    message: "Change the role, the status, the schools or the date of birth.",
  });

export const memberResponseSchema = apiEnvelopeSchema(memberSchema);

/** Lightweight staff directory for pickers (class teachers). */
export const staffOptionSchema = z.object({
  user_id: uuidV7Schema,
  name: z.string(),
  role: membershipRoleSchema,
  /** `null` for every school. */
  institution_ids: z.array(uuidV7Schema).nullable(),
});

export type StaffOption = z.infer<typeof staffOptionSchema>;

export const staffOptionListResponseSchema = apiEnvelopeSchema(z.array(staffOptionSchema));

// ── Invitations ─────────────────────────────────────────────────────────────────────────────────

export const invitationStatusSchema = z.enum([
  "pending",
  "expired",
  "accepted",
  "revoked",
]);
export type InvitationStatus = z.infer<typeof invitationStatusSchema>;

export const invitationSchema = z.object({
  id: uuidV7Schema,
  email: z.email(),
  name: z.string(),
  role: membershipRoleSchema,
  status: invitationStatusSchema,
  invited_by: z.string().nullable(),
  expires_at: z.iso.datetime(),
  last_sent_at: z.iso.datetime(),
  created_at: z.iso.datetime(),
  /** Belongs to a guardian or learner record, so its role is fixed. */
  family: z.boolean(),
  institution_ids: z.array(uuidV7Schema),
});

export type Invitation = z.infer<typeof invitationSchema>;

export const invitationListResponseSchema = apiEnvelopeSchema(z.array(invitationSchema));
export const invitationResponseSchema = apiEnvelopeSchema(invitationSchema);
/** Internal: `guardian` says whose record the corrected address belongs to. */
export const updatedInvitationResponseSchema = invitationResponseSchema.extend({
  guardian: z.object({
    id: uuidV7Schema,
    previous_email: z.string(),
  }).nullable(),
});

export type InvitationListResponse = z.infer<typeof invitationListResponseSchema>;

export const createInvitationRequestSchema = z.object({
  email: emailSchema,
  name: z.string().trim().min(2).max(120),
  role: assignableRoleSchema,
  institution_ids: memberSchoolsSchema.default([]),
});

export type CreateInvitationRequest = z.infer<typeof createInvitationRequestSchema>;

/** One or many people together. Whoever cannot be invited is named in the answer; the others still are. */
export const invitePeopleRequestSchema = z.object({
  items: z.array(createInvitationRequestSchema).min(1).max(MAX_NEW_ITEMS),
});

/** `app_url` is the resolved tenant origin; identity checks it belongs to the tenant. */
export const invitePeopleWithSessionRequestSchema = invitePeopleRequestSchema.extend({
  ...accountSessionSchema.shape,
  app_url: appUrlSchema,
});

export const invitationRefusalSchema = z.enum([
  "ACCESS_ALREADY_LINKED",
  "ACCOUNT_DISABLED",
  "ALREADY_MEMBER",
  "GUARDIAN_NO_EMAIL",
  "INVITATION_CLOSED",
  "INVITATION_EXISTS",
  "MEMBER_ELSEWHERE",
  "RESEND_TOO_SOON",
  "ROLE_NOT_ALLOWED",
  "SCHOOL_NOT_ALLOWED",
  "SCHOOL_REQUIRED",
]);
export type InvitationRefusal = z.infer<typeof invitationRefusalSchema>;

export const invitePeopleResponseSchema = apiEnvelopeSchema(z.object({
  invited: z.number().int().nonnegative(),
  /** `index` is the place in `items`. */
  refused: z.array(z.object({
    index: z.number().int().nonnegative(),
    name: z.string(),
    code: invitationRefusalSchema,
  })),
}));
export type InvitePeopleResponse = z.infer<typeof invitePeopleResponseSchema>;

/**
 * Corrects an open invitation. The old one is revoked, so its link stops working, and a new link goes to
 * the address given here. Family invitations keep their role.
 */
export const updateInvitationRequestSchema = z.object({
  email: emailSchema,
  name: z.string().trim().min(2).max(120),
  role: assignableRoleSchema.optional(),
  institution_ids: memberSchoolsSchema.optional(),
});
export type UpdateInvitationRequest = z.infer<typeof updateInvitationRequestSchema>;
export const updateInvitationWithSessionRequestSchema = updateInvitationRequestSchema.extend({
  ...accountSessionSchema.shape,
  app_url: appUrlSchema,
});

export const invitationActionWithSessionRequestSchema = accountSessionSchema.extend({
  app_url: appUrlSchema,
});

/** As many as the list of invitations shows at once. */
export const resendInvitationsRequestSchema = z.object({
  ids: z.array(uuidV7Schema).min(1).max(500),
});
export const resendInvitationsWithSessionRequestSchema = resendInvitationsRequestSchema.extend({
  ...accountSessionSchema.shape,
  app_url: appUrlSchema,
});
export const resendInvitationsResponseSchema = apiEnvelopeSchema(z.object({
  resent: z.array(z.object({
    id: uuidV7Schema,
    name: z.string(),
  })),
  refused: z.array(z.object({
    name: z.string(),
    code: invitationRefusalSchema,
  })),
}));
export type ResendInvitationsResponse = z.infer<typeof resendInvitationsResponseSchema>;

export const invitationRevokeWithSessionRequestSchema = accountSessionSchema;

export const invitationListWithSessionQuerySchema = accountSessionSchema.extend({
  include_closed: z
    .enum(["true", "false"])
    .default("false")
    .transform(value => value === "true"),
});

const invitationTokenSchema = z.string().min(32).max(256);

/** Shown on the accept page before the invitee chooses a password. */
export const invitationPreviewRequestSchema = z.object({
  token: invitationTokenSchema,
});

export const invitationPreviewWithTenantRequestSchema = invitationPreviewRequestSchema.extend(tenantScopeSchema.shape);

export const invitationPreviewSchema = z.object({
  email: z.email(),
  name: z.string(),
  role: membershipRoleSchema,
  /** The schools chosen for the person, or the organisation when that is all of them. */
  school_names: z.array(z.string()).min(1),
  /** False when the address already has a verified account: the invitee signs in with it. */
  needs_password: z.boolean(),
  expires_at: z.iso.datetime(),
});

export type InvitationPreview = z.infer<typeof invitationPreviewSchema>;

export const invitationPreviewResponseSchema = apiEnvelopeSchema(invitationPreviewSchema);

export const acceptInvitationRequestSchema = z.object({
  token: invitationTokenSchema,
  name: z.string().trim().min(2).max(120).optional(),
  password: passwordSchema.optional(),
});

export type AcceptInvitationRequest = z.infer<typeof acceptInvitationRequestSchema>;

export const acceptInvitationWithTenantRequestSchema = acceptInvitationRequestSchema.extend(tenantScopeSchema.shape);

export const acceptInvitationResponseSchema = z.object({
  ok: z.literal(true),
  email: z.email(),
});

/** Internal: also says which record a family invitation links the account to. */
export const acceptedInvitationResponseSchema = acceptInvitationResponseSchema.extend({
  user_id: uuidV7Schema,
  subject: z.object({
    type: z.enum(["guardian", "learner"]),
    id: uuidV7Schema,
  }).nullable(),
});

/** Browser query string for the invitation list. */
export const invitationListQuerySchema = z.object({
  include_closed: z.enum(["true", "false"]).default("false"),
});

/** Names of tenant members by id, for services that store only the id. */
export const memberNamesRequestSchema = tenantScopeSchema.extend({
  user_ids: z.array(uuidV7Schema).max(500),
});
export const memberNamesResponseSchema = apiEnvelopeSchema(
  z.array(z.object({
    id: uuidV7Schema,
    name: z.string(),
  })),
);
