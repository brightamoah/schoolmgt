import { z } from "zod";
import { isoDateSchema, paginationQuerySchema, tenantScopeSchema, uuidV7Schema } from "../common";
import { feeCategorySchema } from "./fees";
import { billedLearnerSchema } from "./invoices";
import { minorAmountSchema } from "./money";
import { owedAgeSchema, paymentMethodSchema } from "./payments";

const monthSchema = z.string().regex(/^\d{4}-(?:0[1-9]|1[0-2])$/);
/** A level, or the learners without a class. */
const levelValueSchema = z.union([
  uuidV7Schema,
  z.literal("none"),
]);

/** One part of a chart on the fees overview, such as "paid by mobile money". */
export const billingPartSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("state"),
    value: z.enum(["unpaid", "part_paid", "paid"]),
  }),
  z.object({
    kind: z.literal("category"),
    /** One category, or several with commas for the slice that adds the small ones together. */
    value: z.string().max(200).transform(value => value.split(",")).pipe(z.array(feeCategorySchema).min(1)),
  }),
  z.object({
    kind: z.literal("level_paid"),
    value: levelValueSchema,
  }),
  z.object({
    kind: z.literal("level_owed"),
    value: levelValueSchema,
  }),
  z.object({
    kind: z.literal("age"),
    value: owedAgeSchema,
  }),
  z.object({
    kind: z.literal("billed_month"),
    value: monthSchema,
  }),
  z.object({
    kind: z.literal("collected_month"),
    value: monthSchema,
  }),
  z.object({
    kind: z.literal("method"),
    value: paymentMethodSchema,
  }),
]);
export type BillingPart = z.input<typeof billingPartSchema>;

const pageSchema = paginationQuerySchema.extend({ institution_id: uuidV7Schema });
export const billingBreakdownQuerySchema = z.intersection(pageSchema, billingPartSchema);
export const billingBreakdownWithTenantQuerySchema = z.intersection(
  pageSchema.extend({
    ...tenantScopeSchema.shape,
    currency: z.string().length(3),
    today: isoDateSchema,
  }),
  billingPartSchema,
);
export type BillingBreakdownWithTenantQuery = z.infer<typeof billingBreakdownWithTenantQuerySchema>;

export const billingBreakdownItemSchema = z.object({
  id: uuidV7Schema,
  source: z.enum(["invoice", "payment"]),
  number: z.string(),
  /** The invoice's title; null for a payment. */
  title: z.string().nullable(),
  /** Due date of an invoice, or the day a payment was received. */
  date: isoDateSchema,
  /** What this entry adds to the part, so all entries together make its value. */
  amount_minor: z.number().int(),
  learner: billedLearnerSchema,
});
export type BillingBreakdownItem = z.infer<typeof billingBreakdownItemSchema>;

export const billingBreakdownResponseSchema = z.object({
  data: z.array(billingBreakdownItemSchema),
  meta: z.object({
    total: z.number().int().nonnegative(),
    total_minor: minorAmountSchema,
    page: z.number().int().positive(),
    page_size: z.number().int().positive(),
  }),
});
export type BillingBreakdownResponse = z.infer<typeof billingBreakdownResponseSchema>;
