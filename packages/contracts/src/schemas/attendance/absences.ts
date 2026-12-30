import { z } from "zod";
import {
  apiEnvelopeSchema,
  isoDateSchema,
  optionalTextSchema,
  paginatedSchema,
  paginationQuerySchema,
  tenantScopeSchema,
  uuidV7Schema,
} from "../common";
import { absenceReasonSchema, attendanceActorSchema, classRegisterResponseSchema } from "./registers";
import { daysBetween } from "./rules";

/** Mirrors `attendance.absence_request_status`. */
export const absenceRequestStatusSchema = z.enum([
  "pending",
  "approved",
  "declined",
  "withdrawn",
]);
export type AbsenceRequestStatus = z.infer<typeof absenceRequestStatusSchema>;

export const absenceRequestSchema = z.object({
  id: uuidV7Schema,
  learner_id: uuidV7Schema,
  learner_name: z.string(),
  admission_number: z.string(),
  class_name: z.string().nullable(),
  starts_on: isoDateSchema,
  ends_on: isoDateSchema,
  reason: absenceReasonSchema,
  note: z.string().nullable(),
  status: absenceRequestStatusSchema,
  decision_note: z.string().nullable(),
  created_at: z.iso.datetime(),
});
export type AbsenceRequest = z.infer<typeof absenceRequestSchema>;
export const absenceRequestResponseSchema = apiEnvelopeSchema(absenceRequestSchema);
export const familyAbsenceListResponseSchema = apiEnvelopeSchema(z.array(absenceRequestSchema));

/** How far back a family may explain an absence, and the longest one it may ask for. */
export const ABSENCE_BACK_DAYS = 14;
export const ABSENCE_MAX_DAYS = 60;

const requestFields = {
  starts_on: isoDateSchema,
  ends_on: isoDateSchema,
  reason: absenceReasonSchema,
  note: optionalTextSchema(500),
};
function checkDates(input: { starts_on: string; ends_on: string }, ctx: z.RefinementCtx) {
  const days = daysBetween(input.starts_on, input.ends_on);
  if (days < 0 || days >= ABSENCE_MAX_DAYS) {
    ctx.addIssue({
      code: "custom",
      path: ["ends_on"],
      message: "The dates are not valid.",
    });
  }
}
export const requestAbsenceRequestSchema = z.object(requestFields).superRefine(checkDates);
export type RequestAbsenceInput = z.infer<typeof requestAbsenceRequestSchema>;
export const familyAbsenceScopeSchema = tenantScopeSchema.extend({ user_id: uuidV7Schema });
export const familyAbsenceParamsSchema = z.object({ id: uuidV7Schema, absence: uuidV7Schema });
export const requestAbsenceWithTenantRequestSchema = z
  .object({
    ...familyAbsenceScopeSchema.shape,
    today: isoDateSchema,
    ...requestFields,
  })
  .superRefine(checkDates);

export const absenceFilterSchema = z.enum([
  "pending",
  "approved",
  "declined",
  "all",
]);
export type AbsenceFilter = z.infer<typeof absenceFilterSchema>;
export const absenceListQuerySchema = paginationQuerySchema.extend({
  institution_id: uuidV7Schema,
  status: absenceFilterSchema.default("pending"),
});
export const absenceListWithTenantQuerySchema = absenceListQuerySchema.extend({
  ...tenantScopeSchema.shape,
  ...attendanceActorSchema.shape,
});
export type AbsenceListQuery = z.infer<typeof absenceListWithTenantQuerySchema>;
export const absenceListResponseSchema = paginatedSchema(absenceRequestSchema);
export type AbsenceListResponse = z.infer<typeof absenceListResponseSchema>;

const decisionFields = {
  institution_id: uuidV7Schema,
  decision: z.enum(["approved", "declined"]),
  /** The family reads it. */
  note: optionalTextSchema(300),
};
export const decideAbsenceRequestSchema = z.object(decisionFields);
export const decideAbsenceWithTenantRequestSchema = z.object({
  ...tenantScopeSchema.shape,
  ...attendanceActorSchema.shape,
  ...decisionFields,
});
/** Internal: who to tell about the decision. The address never reaches the browser. */
export const decidedAbsenceResponseSchema = absenceRequestResponseSchema.extend({
  notify: z.object({
    email: z.string(),
    name: z.string(),
  }).nullable(),
});

/** Internal: guardians to tell that a learner was marked absent today. */
export const absenceNoticeSchema = z.object({
  learner_name: z.string(),
  email: z.string(),
  name: z.string(),
});
export const savedRegisterResponseSchema = classRegisterResponseSchema.extend({
  notices: z.array(absenceNoticeSchema),
  /** The device had already sent this change: nothing was saved again, and `data` is how the register is now. */
  repeated: z.boolean(),
});
export type AbsenceNotice = z.infer<typeof absenceNoticeSchema>;
