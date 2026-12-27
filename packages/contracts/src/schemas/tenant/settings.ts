import { z } from "zod";
import { apiEnvelopeSchema, appLocaleSchema, uuidV7Schema } from "../common";
import { tenantStatusSchema, themeNeutralColorSchema, themePrimaryColorSchema } from "./tenants";

function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value }).format(0);
    return true;
  }
  catch {
    return false;
  }
}

/** An IANA time zone such as `Africa/Accra` or `UTC`. */
export const timeZoneSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .refine(isTimeZone, { message: "Choose a valid time zone." });

export const tenantDomainSchema = z.object({
  host: z.string().min(1),
  is_primary: z.boolean(),
  verified: z.boolean(),
});

export type TenantDomain = z.infer<typeof tenantDomainSchema>;

/** Who must use two-step sign-in. Mirrors `tenant.two_factor_policy`. */
export const twoFactorPolicySchema = z.enum(["optional", "managers", "staff"]);
export type TwoFactorPolicy = z.infer<typeof twoFactorPolicySchema>;

export const tenantSettingsSchema = z.object({
  id: uuidV7Schema,
  slug: z.string().min(1),
  name: z.string().min(1),
  status: tenantStatusSchema,
  default_locale: appLocaleSchema,
  timezone: z.string().min(1),
  self_signup_enabled: z.boolean(),
  two_factor_policy: twoFactorPolicySchema,
  primary_color: themePrimaryColorSchema,
  neutral_color: themeNeutralColorSchema,
  created_at: z.iso.datetime(),
  domains: z.array(tenantDomainSchema),
});

export type TenantSettings = z.infer<typeof tenantSettingsSchema>;

export const tenantSettingsResponseSchema = apiEnvelopeSchema(tenantSettingsSchema);

export const tenantSettingsInputSchema = z.object({
  name: z.string().trim().min(2).max(120),
  default_locale: appLocaleSchema,
  timezone: timeZoneSchema,
  self_signup_enabled: z.boolean(),
  two_factor_policy: twoFactorPolicySchema.default("optional"),
  primary_color: themePrimaryColorSchema.default("brand"),
  neutral_color: themeNeutralColorSchema.default("zinc"),
});

export type TenantSettingsInput = z.infer<typeof tenantSettingsInputSchema>;

export const tenantSettingsParamsSchema = z.object({
  id: uuidV7Schema,
});

export type TenantSettingsResponse = z.infer<typeof tenantSettingsResponseSchema>;
