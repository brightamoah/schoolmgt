import { z } from "zod";
import { apiEnvelopeSchema, appLocaleSchema, uuidV7Schema } from "../common";

/** Mirrors the `tenant.tenant_status` PostgreSQL enum. */
export const tenantStatusSchema = z.enum([
  "trial",
  "active",
  "past_due",
  "suspended",
  "offboarding",
  "deleted",
]);

export type TenantStatus = z.infer<typeof tenantStatusSchema>;

/** Tenants in these states serve their portal and accept sign-ins. */
export const openTenantStatuses = ["trial", "active", "past_due"] as const satisfies readonly TenantStatus[];

export function isTenantOpen(status: TenantStatus): boolean {
  return (openTenantStatuses as readonly TenantStatus[]).includes(status);
}

export const tenantSummarySchema = z.object({
  id: uuidV7Schema,
  slug: z.string().min(1),
  name: z.string().min(1),
  host: z.string().min(1),
  self_signup_enabled: z.boolean().default(false),
});

export type TenantSummary = z.infer<typeof tenantSummarySchema>;

export const tenantSummaryEnvelopeSchema = apiEnvelopeSchema(tenantSummarySchema);

export const tenantResolveQuerySchema = z.object({
  host: z.string().trim().min(1).max(253),
});

export const tenantContextSchema = z.object({
  tenant_id: uuidV7Schema,
  institution_ids: z.array(uuidV7Schema).default([]),
  locale: appLocaleSchema.default("en"),
  timezone: z.string().min(1).default("UTC"),
});

export type TenantContext = z.infer<typeof tenantContextSchema>;

export const signupPolicySchema = z.object({
  enabled: z.boolean(),
  tenant_name: z.string().min(1),
});

export type SignupPolicy = z.infer<typeof signupPolicySchema>;

export const signupPolicyResponseSchema = apiEnvelopeSchema(signupPolicySchema);
