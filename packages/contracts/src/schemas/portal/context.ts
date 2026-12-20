import { z } from "zod";
import { apiEnvelopeSchema } from "../common";
import { tenantSummarySchema } from "../tenant/tenants";

export const tenantBrandingSchema = z.object({
  name: z.string().min(1),
});

export const tenantContextResponseSchema = apiEnvelopeSchema(
  tenantSummarySchema.extend({
    branding: tenantBrandingSchema,
  }),
);

export type TenantContextResponse = z.infer<typeof tenantContextResponseSchema>;
