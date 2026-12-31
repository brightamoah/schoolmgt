import { z } from "zod";
import {
  apiEnvelopeSchema,
  institutionScopeSchema,
  isoDateSchema,
  tenantScopeSchema,
  uuidV7Schema,
} from "../common";
import { mailBatchCountsSchema } from "../notification/mail";
import { actorChangeFields, optionalChangeField } from "../system/deviceChange";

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

/** `repeated`: a device had already sent this, so nothing was saved again. */
export const savedAnnouncementResponseSchema = announcementResponseSchema.extend({
  repeated: z.boolean(),
});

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
/** The ID of a new announcement, when a device made it. */
const newOnDevice = {
  id: uuidV7Schema.optional(),
};
const oneTarget = {
  check: (input: { level_id: string | null; class_group_id: string | null }) => !input.level_id || !input.class_group_id,
  params: {
    message: "Choose a level or a class, not both.",
    path: ["class_group_id"],
  },
};
export const announcementInputSchema = z
  .object({
    institution_id: uuidV7Schema,
    ...announcementFields,
    ...newOnDevice,
    ...optionalChangeField,
  })
  .refine(oneTarget.check, oneTarget.params);
export type AnnouncementInput = z.infer<typeof announcementInputSchema>;
export const announcementWithTenantInputSchema = z
  .object({
    ...institutionScopeSchema.shape,
    ...announcementFields,
    ...newOnDevice,
    ...actorChangeFields,
  })
  .refine(oneTarget.check, oneTarget.params);

/** Announcements a family sees, from the schools and classes of the learners linked to the account. */
export const familyAnnouncementsWithTenantQuerySchema = tenantScopeSchema.extend({
  user_id: uuidV7Schema,
  today: isoDateSchema,
});

/** The portal's list for people who write announcements: how far the emails are, by announcement. */
export const announcementPageResponseSchema = announcementListResponseSchema.extend({
  emails: z.record(z.string(), mailBatchCountsSchema).default({}),
});
export type AnnouncementPageResponse = z.infer<typeof announcementPageResponseSchema>;

export const emailAnnouncementRequestSchema = z.object({ institution_id: uuidV7Schema });
/** `tenant_name` and `app_url` come from the portal, which knows the school's address. */
export const emailAnnouncementWithTenantRequestSchema = emailAnnouncementRequestSchema.extend({
  ...tenantScopeSchema.shape,
  tenant_name: z.string().max(200),
  app_url: z.url().max(300),
});
export type EmailAnnouncementJob = z.infer<typeof emailAnnouncementWithTenantRequestSchema>;
export const emailAnnouncementResponseSchema = apiEnvelopeSchema(z.object({
  title: z.string(),
  recipients: z.number().int().nonnegative(),
}));

/** One step of the workflow: queues the next guardians after this address. */
export const emailAnnouncementStepRequestSchema = emailAnnouncementWithTenantRequestSchema.extend({
  after: z.string().max(254).nullable(),
});
export const emailAnnouncementStepResponseSchema = apiEnvelopeSchema(z.object({
  next: z.string().nullable(),
}));
