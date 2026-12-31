import { z } from "zod";
import { apiEnvelopeSchema, uuidV7Schema } from "../common";
import { accountSessionSchema } from "../identity/account";

/** What a change on a device is about. Has the names of the device's own queue. */
export const queuedKindSchema = z.enum([
  "register",
  "marks",
  "assessment",
  "admission",
  "learner",
  "payment",
  "guardian",
  "request",
]);
export type QueuedKind = z.infer<typeof queuedKindSchema>;

/** A device says who works on it. `wiped`: it has just removed everything, as an administrator asked. */
export const registerDeviceRequestSchema = z.object({
  device_id: uuidV7Schema,
  wiped: z.boolean().default(false),
});
export const registerDeviceWithSessionRequestSchema = registerDeviceRequestSchema.extend({
  ...accountSessionSchema.shape,
  user_agent: z.string().max(400).nullable(),
});
export const deviceWithSessionQuerySchema = accountSessionSchema.extend({ device_id: uuidV7Schema });
export const deviceStateResponseSchema = apiEnvelopeSchema(z.object({
  /** Everything of this person has to be removed from it. */
  cleared: z.boolean(),
  /** An administrator allowed health notes on it. */
  health_approved: z.boolean(),
}));
export type DeviceStateResponse = z.infer<typeof deviceStateResponseSchema>;

/** Asked without signing in: a cleared device has no session any more. */
export const checkDeviceRequestSchema = z.object({
  device_id: uuidV7Schema,
  user_ids: z.array(uuidV7Schema).min(1).max(20),
});
export const checkDeviceWithTenantRequestSchema = checkDeviceRequestSchema.extend({ tenant_id: uuidV7Schema });
export const checkDeviceResponseSchema = apiEnvelopeSchema(z.object({
  cleared: z.array(uuidV7Schema),
}));

export const memberDeviceSchema = z.object({
  id: uuidV7Schema,
  user_id: uuidV7Schema,
  user_name: z.string(),
  user_agent: z.string().nullable(),
  last_seen_at: z.iso.datetime(),
  health_approved: z.boolean(),
  /** Only people who manage learners have health notes to keep. */
  sees_health: z.boolean(),
  /** `clearing` until the device has been online and removed everything. */
  state: z.enum(["active", "clearing", "cleared"]),
});
export type MemberDevice = z.infer<typeof memberDeviceSchema>;
export const memberDeviceListResponseSchema = apiEnvelopeSchema(z.array(memberDeviceSchema));
export const memberDeviceResponseSchema = apiEnvelopeSchema(memberDeviceSchema);

export const deviceWithSessionRequestSchema = accountSessionSchema.extend({ id: uuidV7Schema });
export const approveDeviceRequestSchema = z.object({
  health: z.boolean(),
});
export const approveDeviceWithSessionRequestSchema = deviceWithSessionRequestSchema.extend(approveDeviceRequestSchema.shape);

export const reportRefusedRequestSchema = z.object({
  device_id: uuidV7Schema,
  institution_id: uuidV7Schema.nullable(),
  change_id: uuidV7Schema,
  kind: queuedKindSchema,
  name: z.string().trim().min(1).max(200),
  code: z.string().max(80),
  reason: z.string().trim().min(1).max(400),
  made_at: z.iso.datetime({ offset: true }),
});
export type ReportRefusedRequest = z.infer<typeof reportRefusedRequestSchema>;
export const reportRefusedWithSessionRequestSchema = reportRefusedRequestSchema.extend(accountSessionSchema.shape);

export const settleRefusedRequestSchema = z.object({
  change_id: uuidV7Schema,
  outcome: z.enum(["sent", "discarded"]),
});
export const settleRefusedWithSessionRequestSchema = settleRefusedRequestSchema.extend(accountSessionSchema.shape);

export const refusedChangeSchema = z.object({
  id: uuidV7Schema,
  user_id: uuidV7Schema,
  user_name: z.string(),
  kind: queuedKindSchema,
  name: z.string(),
  reason: z.string(),
  made_at: z.iso.datetime(),
  settled_at: z.iso.datetime().nullable(),
  outcome: z.enum(["sent", "discarded"]).nullable(),
});
export type RefusedChange = z.infer<typeof refusedChangeSchema>;
export const refusedChangeListResponseSchema = apiEnvelopeSchema(z.array(refusedChangeSchema));
