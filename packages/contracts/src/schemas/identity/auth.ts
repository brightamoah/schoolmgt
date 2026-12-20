import { z } from "zod";
import {
  appUrlSchema,
  emailSchema,
  okResponseSchema,
  passwordSchema,
  uuidV7Schema,
} from "../common";

export const signupRoleSchema = z.enum(["learner", "guardian"]);
export type SignupRole = z.infer<typeof signupRoleSchema>;

const tokenSchema = z.string().min(20).max(512);

export const loginRequestSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(256),
});

export type LoginRequest = z.infer<typeof loginRequestSchema>;

export const loginWithTenantRequestSchema = loginRequestSchema.extend({
  tenant_id: uuidV7Schema,
});

export type LoginWithTenantRequest = z.infer<typeof loginWithTenantRequestSchema>;

export const signupRequestSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: emailSchema,
  password: passwordSchema,
  role: signupRoleSchema.default("learner"),
});

export type SignupRequest = z.infer<typeof signupRequestSchema>;

/**
 * `app_url` is built by the portal from the resolved tenant domain; identity re-checks that its
 * host belongs to the tenant before putting it in an email.
 */
export const signupWithTenantRequestSchema = signupRequestSchema.extend({
  tenant_id: uuidV7Schema,
  app_url: appUrlSchema,
});

export type SignupWithTenantRequest = z.infer<typeof signupWithTenantRequestSchema>;

/** Identical for new, unverified and existing emails so signup cannot be used to enumerate accounts. */
export const signupResponseSchema = z.object({
  ok: z.literal(true),
  verification_required: z.literal(true),
});

export type SignupResponse = z.infer<typeof signupResponseSchema>;

export const verifyEmailRequestSchema = z.object({
  token: tokenSchema,
});

export const verifyEmailWithTenantRequestSchema = verifyEmailRequestSchema.extend({
  tenant_id: uuidV7Schema,
});

export const resendVerificationRequestSchema = z.object({
  email: emailSchema,
});

export const resendVerificationWithTenantRequestSchema = resendVerificationRequestSchema.extend({
  tenant_id: uuidV7Schema,
  app_url: appUrlSchema,
});

export const forgotPasswordRequestSchema = z.object({
  email: emailSchema,
});

export const forgotPasswordWithTenantRequestSchema = forgotPasswordRequestSchema.extend({
  tenant_id: uuidV7Schema,
  app_url: appUrlSchema,
});

export const resetPasswordRequestSchema = z.object({
  token: tokenSchema,
  password: passwordSchema,
});

export const resetPasswordWithTenantRequestSchema = resetPasswordRequestSchema.extend({
  tenant_id: uuidV7Schema,
});

export const changePasswordRequestSchema = z.object({
  current_password: z.string().min(1).max(256),
  new_password: passwordSchema,
});

export type ChangePasswordRequest = z.infer<typeof changePasswordRequestSchema>;

export const changePasswordWithTenantRequestSchema = changePasswordRequestSchema.extend({
  session_id: uuidV7Schema,
  tenant_id: uuidV7Schema,
});

export const logoutRequestSchema = z.object({
  session_id: uuidV7Schema,
  tenant_id: uuidV7Schema,
});

export const authOkResponseSchema = okResponseSchema;
