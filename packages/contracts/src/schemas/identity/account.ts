import { z } from "zod";
import { apiEnvelopeSchema, birthDateSchema, isoDateSchema, uuidV7Schema } from "../common";
import { dashboardLayoutSchema, saveDashboardLayoutRequestSchema } from "../portal/dashboardLayout";
import { membershipRoleSchema } from "./membership";

/**
 * Identifies the signed-in user to identity. The portal takes both values from its sealed session,
 * never from the browser; identity resolves the user from the live session.
 */
export const accountSessionSchema = z.object({
  tenant_id: uuidV7Schema,
  session_id: uuidV7Schema,
});

export type AccountSession = z.infer<typeof accountSessionSchema>;

/** Query string variant of `accountSessionSchema` for GET requests. */
export const accountSessionQuerySchema = accountSessionSchema;

export const accountProfileSchema = z.object({
  id: uuidV7Schema,
  name: z.string().min(1),
  email: z.email(),
  role: membershipRoleSchema,
  email_verified: z.boolean(),
  member_since: z.iso.datetime(),
  last_login_at: z.iso.datetime().nullable(),
  /** Only staff have one here; colleagues see the day, never the year. */
  date_of_birth: isoDateSchema.nullable(),
  /** How they arranged their dashboard; null for the normal order. A layout of an older version counts as none. */
  dashboard_layout: dashboardLayoutSchema.nullable().catch(null),
});

export type AccountProfile = z.infer<typeof accountProfileSchema>;

export const accountProfileResponseSchema = apiEnvelopeSchema(accountProfileSchema);

export const updateProfileRequestSchema = z.object({
  name: z.string().trim().min(2).max(120),
  /** Left out keeps what is there; null removes it. */
  date_of_birth: birthDateSchema.nullable().optional(),
});

export type UpdateProfileRequest = z.infer<typeof updateProfileRequestSchema>;

export const updateProfileWithSessionRequestSchema = updateProfileRequestSchema.extend(
  accountSessionSchema.shape,
);

export const saveDashboardLayoutWithSessionRequestSchema = saveDashboardLayoutRequestSchema.extend(accountSessionSchema.shape);

export const accountSessionItemSchema = z.object({
  id: uuidV7Schema,
  current: z.boolean(),
  ip: z.string().nullable(),
  user_agent: z.string().nullable(),
  created_at: z.iso.datetime(),
  last_seen_at: z.iso.datetime(),
  expires_at: z.iso.datetime(),
});

export type AccountSessionItem = z.infer<typeof accountSessionItemSchema>;

export const accountSessionListResponseSchema = apiEnvelopeSchema(z.array(accountSessionItemSchema));

export const revokeSessionParamsSchema = z.object({
  id: uuidV7Schema,
});

export const revokeSessionWithSessionRequestSchema = accountSessionSchema.extend({
  target_session_id: uuidV7Schema,
});

export const revokeSessionsResponseSchema = z.object({
  ok: z.literal(true),
  revoked: z.number().int().nonnegative(),
});

export type RevokeSessionsResponse = z.infer<typeof revokeSessionsResponseSchema>;

export const updateProfileResponseSchema = apiEnvelopeSchema(z.object({
  name: z.string().min(1),
}));

export type AccountProfileResponse = z.infer<typeof accountProfileResponseSchema>;
export type AccountSessionListResponse = z.infer<typeof accountSessionListResponseSchema>;
