import { z } from "zod";
import {
  apiEnvelopeSchema,
  institutionScopeSchema,
  isoDateSchema,
  tenantScopeSchema,
  uuidV7Schema,
} from "../common";

/** Mirrors `communication.announcement_audience`; `everyone` is staff and families. */
export const announcementAudienceSchema = z.enum(["everyone", "families", "staff"]);
export type AnnouncementAudience = z.infer<typeof announcementAudienceSchema>;

export const announcementSchema = z.object({
  id: uuidV7Schema,
  institution_id: uuidV7Schema,
  audience: announcementAudienceSchema,
  level_id: uuidV7Schema.nullable(),
  class_group_id: uuidV7Schema.nullable(),
  /** The level or class it is for; null for the whole school. */
  target_name: z.string().nullable(),
  title: z.string(),
  body: z.string(),
  pinned: z.boolean(),
  expires_on: isoDateSchema.nullable(),
  emailed_at: z.iso.datetime().nullable(),
  created_at: z.iso.datetime(),
});
export type Announcement = z.infer<typeof announcementSchema>;
export const announcementListResponseSchema = apiEnvelopeSchema(z.array(announcementSchema));
export const announcementResponseSchema = apiEnvelopeSchema(announcementSchema);

export const announcementListQuerySchema = z.object({ institution_id: uuidV7Schema });
export const announcementListWithTenantQuerySchema = institutionScopeSchema.extend({
  today: isoDateSchema,
  /** People who write announcements also see those that ended. */
  include_ended: z.stringbool().default(false),
});

const announcementFields = {
  audience: announcementAudienceSchema,
  level_id: uuidV7Schema.nullish().transform(value => value ?? null),
  class_group_id: uuidV7Schema.nullish().transform(value => value ?? null),
  title: z.string().trim().min(3).max(140),
  body: z.string().trim().min(3).max(2000),
  pinned: z.boolean().default(false),
  expires_on: isoDateSchema.nullish().transform(value => value ?? null),
};
const oneTarget = {
  check: (input: { level_id: string | null; class_group_id: string | null }) => !input.level_id || !input.class_group_id,
  params: {
    message: "Choose a level or a class, not both.",
    path: ["class_group_id"],
  },
};
export const announcementInputSchema = z
  .object({ institution_id: uuidV7Schema, ...announcementFields })
  .refine(oneTarget.check, oneTarget.params);
export type AnnouncementInput = z.infer<typeof announcementInputSchema>;
export const announcementWithTenantInputSchema = z
  .object({
    ...institutionScopeSchema.shape,
    ...announcementFields,
    actor_user_id: uuidV7Schema,
  })
  .refine(oneTarget.check, oneTarget.params);

/** Announcements a family sees, from the schools and classes of the learners linked to the account. */
export const familyAnnouncementsWithTenantQuerySchema = tenantScopeSchema.extend({
  user_id: uuidV7Schema,
  today: isoDateSchema,
});

/** Guardians one request emails; the page asks again with `next` until it is null. */
export const ANNOUNCEMENT_EMAIL_BATCH = 200;
export const emailAnnouncementRequestSchema = z.object({
  institution_id: uuidV7Schema,
  after: z.string().max(254).nullish().transform(value => value ?? null),
});
export const announcementRecipientsRequestSchema = emailAnnouncementRequestSchema.extend(tenantScopeSchema.shape);
export const announcementRecipientsResponseSchema = apiEnvelopeSchema(z.object({
  title: z.string(),
  body: z.string(),
  recipients: z.array(z.object({
    email: z.string(),
    name: z.string(),
  })),
  next: z.string().nullable(),
}));
export const emailAnnouncementResponseSchema = apiEnvelopeSchema(z.object({
  title: z.string(),
  sent: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
  next: z.string().nullable(),
}));
export type EmailAnnouncementResponse = z.infer<typeof emailAnnouncementResponseSchema>;
