import { z } from "zod";
import { apiEnvelopeSchema } from "../common";
import { tenantSummarySchema, themeNeutralColorSchema, themePrimaryColorSchema } from "../tenant/tenants";

export const tenantBrandingSchema = z.object({
  name: z.string().min(1),
  primary_color: themePrimaryColorSchema.default("brand"),
  neutral_color: themeNeutralColorSchema.default("zinc"),
});

/** `data` is null on the system's own address, which belongs to no school. */
export const tenantContextResponseSchema = apiEnvelopeSchema(
  tenantSummarySchema.omit({ logo_ref: true }).extend({
    branding: tenantBrandingSchema,
    /** Signed, expiring link on the school's own address. */
    logo_url: z.string().startsWith("/api/branding/logo?").nullable(),
  }).nullable(),
);

export type TenantContextResponse = z.infer<typeof tenantContextResponseSchema>;
