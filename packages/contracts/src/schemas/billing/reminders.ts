import { z } from "zod";
import { apiEnvelopeSchema, isoDateSchema, tenantScopeSchema, uuidV7Schema } from "../common";
import { billingContextSchema } from "./fees";
import { minorAmountSchema } from "./money";

/** The same family is not reminded again within this many days. */
export const REMINDER_PAUSE_DAYS = 3;
export const MAX_REMINDER_INVOICES = 100;

export const remindFeesRequestSchema = z.object({
  institution_id: uuidV7Schema,
  invoice_ids: z.array(uuidV7Schema).min(1).max(MAX_REMINDER_INVOICES),
});
export const prepareRemindersRequestSchema = remindFeesRequestSchema.extend(billingContextSchema.shape);

/** One learner's whole balance, and the guardians who pay. */
export const feeReminderSchema = z.object({
  learner_id: uuidV7Schema,
  learner_name: z.string(),
  balance_minor: minorAmountSchema,
  currency: z.string().length(3),
  /** The earliest unpaid due date. */
  due_on: isoDateSchema,
  recipients: z.array(z.object({
    email: z.string(),
    name: z.string(),
  })),
});
export type FeeReminder = z.infer<typeof feeReminderSchema>;
export const prepareRemindersResponseSchema = apiEnvelopeSchema(z.object({
  reminders: z.array(feeReminderSchema),
  /** Learners with nothing to pay, reminded in the last days, or without an email address. */
  skipped: z.number().int().nonnegative(),
}));

export const recordRemindersRequestSchema = z.object({
  ...tenantScopeSchema.shape,
  institution_id: uuidV7Schema,
  actor_user_id: uuidV7Schema,
  sent: z.array(z.object({ learner_id: uuidV7Schema, balance_minor: minorAmountSchema })).min(1).max(MAX_REMINDER_INVOICES),
});

export const remindFeesResponseSchema = apiEnvelopeSchema(z.object({
  /** Learners whose guardians were emailed. */
  sent: z.number().int().nonnegative(),
  skipped: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
}));
