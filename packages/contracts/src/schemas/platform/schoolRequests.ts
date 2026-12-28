import { z } from "zod";
import { apiEnvelopeSchema, appLocaleSchema, appUrlSchema, paginatedSchema, paginationQuerySchema, uuidV7Schema } from "../common";
import { consoleSessionSchema } from "./operators";
import { createSchoolRequestSchema, createSchoolWithSessionRequestSchema } from "./schools";

/** What a school fills in on the system's own address. The rules are those of creating a school. */
export const schoolRequestInputSchema = createSchoolRequestSchema.extend({
  country_code: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/),
  phone: z.string().trim().max(40).default(""),
  note: z.string().trim().max(1000).default(""),
});
export type SchoolRequestInput = z.input<typeof schoolRequestInputSchema>;

/** `app_url` is the system's own address, from the portal's settings. */
export const schoolRequestWithUrlSchema = schoolRequestInputSchema.extend({ app_url: appUrlSchema });

export const confirmSchoolRequestSchema = z.object({
  token: z.string().min(20).max(512),
});
/** `console_url` is null while the console has no address; then nobody can be told by email. */
export const confirmSchoolRequestWithUrlSchema = confirmSchoolRequestSchema.extend({
  console_url: appUrlSchema.nullable(),
});
export const schoolRequestConfirmedResponseSchema = apiEnvelopeSchema(z.object({
  name: z.string(),
}));
export type SchoolRequestConfirmedResponse = z.infer<typeof schoolRequestConfirmedResponseSchema>;

/** Unconfirmed requests are never shown. */
export const schoolRequestStatusSchema = z.enum(["pending", "approved", "declined"]);
export type SchoolRequestStatus = z.infer<typeof schoolRequestStatusSchema>;

export const schoolRequestSchema = z.object({
  id: uuidV7Schema,
  status: schoolRequestStatusSchema,
  name: z.string(),
  slug: z.string(),
  country_code: z.string(),
  timezone: z.string(),
  default_locale: appLocaleSchema,
  admin_name: z.string(),
  admin_email: z.email(),
  phone: z.string().nullable(),
  note: z.string().nullable(),
  decided_by_name: z.string().nullable(),
  decided_at: z.iso.datetime().nullable(),
  decline_reason: z.string().nullable(),
  created_at: z.iso.datetime(),
});
export type SchoolRequest = z.infer<typeof schoolRequestSchema>;

export const schoolRequestListQuerySchema = paginationQuerySchema.extend({
  status: schoolRequestStatusSchema.default("pending"),
});
export const schoolRequestListWithSessionQuerySchema = schoolRequestListQuerySchema.extend(consoleSessionSchema.shape);
export const schoolRequestListResponseSchema = paginatedSchema(schoolRequestSchema).extend({
  host_suffix: z.string(),
});
export type SchoolRequestListResponse = z.infer<typeof schoolRequestListResponseSchema>;

/** Approving creates the school with these details, which may correct what was sent. */
export const approveSchoolRequestSchema = createSchoolRequestSchema;
export const approveSchoolRequestWithSessionSchema = createSchoolWithSessionRequestSchema;

export const declineSchoolRequestSchema = z.object({
  reason: z.string().trim().min(3).max(500),
});
export const declineSchoolRequestWithSessionSchema = declineSchoolRequestSchema.extend(consoleSessionSchema.shape);
export const schoolRequestDeclinedResponseSchema = apiEnvelopeSchema(schoolRequestSchema);
