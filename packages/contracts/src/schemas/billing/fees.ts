import { z } from "zod";
import { apiEnvelopeSchema, institutionScopeSchema, isoDateSchema, uuidV7Schema } from "../common";
import { learnerAudienceSchema } from "../student/audience";
import { positiveMinorAmountSchema } from "./money";

/** Mirrors `billing.fee_category`. */
export const feeCategorySchema = z.enum([
  "tuition",
  "admission",
  "boarding",
  "feeding",
  "transport",
  "examination",
  "books",
  "uniform",
  "association",
  "facilities",
  "other",
]);
export type FeeCategory = z.infer<typeof feeCategorySchema>;

/** Mirrors `billing.fee_audience`. */
export const feeAudienceSchema = z.enum(["all", "day", "boarding"]);
export type FeeAudience = z.infer<typeof feeAudienceSchema>;

export const feeLineSchema = z.object({
  category: feeCategorySchema,
  description: z.string().trim().min(1).max(120),
  audience: feeAudienceSchema,
  amount_minor: positiveMinorAmountSchema,
});
export type FeeLine = z.infer<typeof feeLineSchema>;

export const feeStructureSchema = z.object({
  id: uuidV7Schema,
  institution_id: uuidV7Schema,
  academic_year_id: uuidV7Schema,
  academic_period_id: uuidV7Schema.nullable(),
  period_name: z.string().nullable(),
  name: z.string(),
  currency: z.string().length(3),
  due_on: isoDateSchema,
  /** Empty means every level. */
  level_ids: z.array(uuidV7Schema),
  lines: z.array(feeLineSchema),
  /** Invoices issued and not cancelled. Fees with invoices can no longer be changed. */
  invoice_count: z.number().int().nonnegative(),
});
export type FeeStructure = z.infer<typeof feeStructureSchema>;

export const feeStructureListResponseSchema = apiEnvelopeSchema(z.array(feeStructureSchema));
export const feeStructureResponseSchema = apiEnvelopeSchema(feeStructureSchema);

export const feeStructureListQuerySchema = z.object({
  institution_id: uuidV7Schema,
  academic_year_id: uuidV7Schema.optional(),
});
export const feeStructureListWithTenantQuerySchema = institutionScopeSchema.extend({
  academic_year_id: uuidV7Schema.optional(),
});

export const saveFeeStructureRequestSchema = z.object({
  institution_id: uuidV7Schema,
  academic_year_id: uuidV7Schema,
  academic_period_id: uuidV7Schema.nullable(),
  name: z.string().trim().min(2).max(80),
  due_on: isoDateSchema,
  level_ids: z.array(uuidV7Schema).max(60).transform(ids => [
    ...new Set(ids),
  ]),
  lines: z.array(feeLineSchema).min(1).max(40),
});
export type SaveFeeStructureRequest = z.infer<typeof saveFeeStructureRequestSchema>;

/** Set by the portal from the live session and the school's own settings, never by the browser. */
export const billingContextSchema = z.object({
  tenant_id: uuidV7Schema,
  actor_user_id: uuidV7Schema,
  institution_code: z.string().min(1).max(24),
  currency: z.string().regex(/^[A-Z]{3}$/),
  /** Today in the school's time zone. */
  today: isoDateSchema,
});
export type BillingContext = z.infer<typeof billingContextSchema>;

export const saveFeeStructureWithContextRequestSchema = saveFeeStructureRequestSchema.extend(billingContextSchema.shape);

export const issueFeesRequestSchema = z.object({
  institution_id: uuidV7Schema,
  /** Counts who would be billed without creating anything. */
  dry_run: z.boolean().default(false),
  /** Only some of the learners the fees apply to. Everyone when left out. */
  audience: learnerAudienceSchema.optional(),
});
export const issueFeesWithContextRequestSchema = issueFeesRequestSchema.extend(billingContextSchema.shape);

/** Learners listed in a preview; the counts always cover everyone. */
export const ISSUE_PREVIEW_LIMIT = 500;

export const issueRecipientSchema = z.object({
  id: uuidV7Schema,
  name: z.string(),
  admission_number: z.string(),
  class_name: z.string().nullable(),
  status: z.enum(["due", "already_billed", "not_applicable"]),
  total_minor: z.number().int().nonnegative(),
});
export type IssueRecipient = z.infer<typeof issueRecipientSchema>;

export const issueFeesResultSchema = z.object({
  issued: z.number().int().nonnegative(),
  already_billed: z.number().int().nonnegative(),
  /** Enrolled learners none of whose lines apply (for example only boarding fees). */
  not_applicable: z.number().int().nonnegative(),
  total_minor: z.number().int().nonnegative(),
  currency: z.string().length(3),
  /** Only in a preview. */
  recipients: z.array(issueRecipientSchema).default([]),
});
export type IssueFeesResult = z.infer<typeof issueFeesResultSchema>;
export const issueFeesResponseSchema = apiEnvelopeSchema(issueFeesResultSchema);
