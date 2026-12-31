import { z } from "zod";
import {
  apiEnvelopeSchema,
  institutionScopeSchema,
  isoDateSchema,
  optionalTextSchema,
  paginatedSchema,
  paginationQuerySchema,
  tenantScopeSchema,
  uuidV7Schema,
} from "../common";
import { idListSchema } from "../student/audience";
import { deviceChangeSchema } from "../system/deviceChange";
import { billingContextSchema, feeCategorySchema } from "./fees";
import { billedLearnerSchema, invoiceDetailSchema, invoiceSchema } from "./invoices";
import { minorAmountSchema, positiveMinorAmountSchema } from "./money";

/** Mirrors `billing.payment_method`. */
export const paymentMethodSchema = z.enum([
  "cash",
  "mobile_money",
  "bank_transfer",
  "bank_deposit",
  "card",
  "cheque",
  "other",
]);
export type PaymentMethod = z.infer<typeof paymentMethodSchema>;

export const paymentSchema = z.object({
  id: uuidV7Schema,
  institution_id: uuidV7Schema,
  receipt_number: z.string(),
  currency: z.string().length(3),
  amount_minor: positiveMinorAmountSchema,
  method: paymentMethodSchema,
  reference: z.string().nullable(),
  paid_by: z.string().nullable(),
  note: z.string().nullable(),
  received_on: isoDateSchema,
  status: z.enum(["recorded", "reversed"]),
  reversal_reason: z.string().nullable(),
  allocations: z.array(z.object({
    invoice_number: z.string(),
    title: z.string(),
    amount_minor: positiveMinorAmountSchema,
  })),
  learner: billedLearnerSchema,
});
export type Payment = z.infer<typeof paymentSchema>;

export const paymentResponseSchema = apiEnvelopeSchema(paymentSchema);
/** `repeated`: the payment was recorded before, so nothing was saved again. */
export const savedPaymentResponseSchema = paymentResponseSchema.extend({
  repeated: z.boolean(),
});
export const paymentListResponseSchema = paginatedSchema(paymentSchema);
export type PaymentListResponse = z.infer<typeof paymentListResponseSchema>;

export const paymentListQuerySchema = paginationQuerySchema.extend({
  institution_id: uuidV7Schema,
  search: z.string().trim().max(120).optional(),
  method: paymentMethodSchema.optional(),
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
  /** Chosen payments, separated by commas. */
  ids: idListSchema.optional(),
});
export const paymentListWithTenantQuerySchema = paymentListQuerySchema.extend(tenantScopeSchema.shape);
export type PaymentListWithTenantQuery = z.infer<typeof paymentListWithTenantQuerySchema>;

export const recordPaymentRequestSchema = z.object({
  institution_id: uuidV7Schema,
  learner_id: uuidV7Schema,
  /** One id per form; a repeated submit returns the first payment. */
  request_id: z.uuid(),
  amount_minor: positiveMinorAmountSchema,
  method: paymentMethodSchema,
  reference: optionalTextSchema(80),
  paid_by: optionalTextSchema(120),
  note: optionalTextSchema(240),
  received_on: isoDateSchema,
  /** A number set aside for this person's device, already on the receipt they gave out. */
  receipt_number: z.string().trim().min(1).max(80).optional(),
  change: deviceChangeSchema.optional(),
});
export type RecordPaymentRequest = z.input<typeof recordPaymentRequestSchema>;
export const recordPaymentWithContextRequestSchema = recordPaymentRequestSchema.extend(billingContextSchema.shape);

export const reversePaymentRequestSchema = z.object({
  institution_id: uuidV7Schema,
  reason: z.string().trim().min(3).max(240),
});
export const reversePaymentWithContextRequestSchema = reversePaymentRequestSchema.extend(billingContextSchema.shape);

/** Everything a learner owes and has paid. */
export const learnerAccountSchema = z.object({
  learner: billedLearnerSchema,
  currency: z.string().length(3),
  billed_minor: minorAmountSchema,
  paid_minor: minorAmountSchema,
  /** Still to pay on issued invoices. */
  owed_minor: minorAmountSchema,
  overdue_minor: minorAmountSchema,
  /** Received but not used by any invoice yet. */
  credit_minor: minorAmountSchema,
  invoices: z.array(invoiceDetailSchema),
  payments: z.array(paymentSchema),
});
export type LearnerAccount = z.infer<typeof learnerAccountSchema>;
export const learnerAccountResponseSchema = apiEnvelopeSchema(learnerAccountSchema);

export const learnerAccountQuerySchema = z.object({ institution_id: uuidV7Schema });
export const learnerAccountWithTenantQuerySchema = institutionScopeSchema.extend({
  currency: billingContextSchema.shape.currency,
  today: isoDateSchema,
});

export const billingSummaryQuerySchema = z.object({ institution_id: uuidV7Schema });
export const billingSummaryWithTenantQuerySchema = learnerAccountWithTenantQuerySchema;

export const billingSummarySchema = z.object({
  currency: z.string().length(3),
  billed_minor: minorAmountSchema,
  collected_minor: minorAmountSchema,
  owed_minor: minorAmountSchema,
  overdue_minor: minorAmountSchema,
  learners_owing: z.number().int().nonnegative(),
  /** The last six months, oldest first. */
  by_month: z.array(z.object({
    month: z.string().regex(/^\d{4}-\d{2}$/),
    amount_minor: minorAmountSchema,
  })),
  by_method: z.array(z.object({ method: paymentMethodSchema, amount_minor: minorAmountSchema })),
});
export type BillingSummary = z.infer<typeof billingSummarySchema>;
export const billingSummaryResponseSchema = apiEnvelopeSchema(billingSummarySchema);

/** How long money has been waiting for: not due yet, or days after the due date. */
export const owedAgeSchema = z.enum([
  "not_due",
  "up_to_30",
  "up_to_60",
  "over_60",
]);
export type OwedAge = z.infer<typeof owedAgeSchema>;

/** Everything the fees overview shows, in one answer. */
export const billingOverviewSchema = z.object({
  summary: billingSummarySchema,
  /** Invoiced in the same months as `summary.by_month`. */
  billed_by_month: billingSummarySchema.shape.by_month,
  /** Null level: learners without a class now. In the order of the levels. */
  by_level: z.array(z.object({
    level_id: uuidV7Schema.nullable(),
    level: z.string().nullable(),
    paid_minor: minorAmountSchema,
    owed_minor: minorAmountSchema,
  })),
  /** After discounts, the largest first. */
  by_category: z.array(z.object({ category: feeCategorySchema, amount_minor: minorAmountSchema })),
  /** Always all four ages. */
  by_age: z.array(z.object({ age: owedAgeSchema, amount_minor: minorAmountSchema })),
  by_state: z.array(z.object({
    state: z.enum(["unpaid", "part_paid", "paid"]),
    count: z.number().int().nonnegative(),
  })),
  /** The invoices overdue for the longest. */
  overdue: z.array(invoiceSchema),
});
export type BillingOverview = z.infer<typeof billingOverviewSchema>;
export const billingOverviewResponseSchema = apiEnvelopeSchema(billingOverviewSchema);
