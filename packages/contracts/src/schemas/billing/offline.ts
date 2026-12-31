import type { NumberFormat } from "./numbering";
import type { LearnerAccount } from "./payments";
import { z } from "zod";
import { apiEnvelopeSchema, compiled, institutionScopeSchema, isoDateSchema, uuidV7Schema } from "../common";
import { billingContextSchema } from "./fees";
import { billedLearnerSchema } from "./invoices";
import { minorAmountSchema } from "./money";

// ── What a device keeps to receive payments ──────────────────────────────────────────────────────

export const BALANCES_PER_ANSWER = 200;

/** The last learner of the page before. An ID instead of a page number, so nobody is skipped when the list changes. */
const afterField = uuidV7Schema.optional();
export const feesOfflineQuerySchema = z.object({ institution_id: uuidV7Schema, after: afterField });
export const feesOfflineWithTenantQuerySchema = institutionScopeSchema.extend({
  after: afterField,
  currency: billingContextSchema.shape.currency,
});

const balanceSchema = billedLearnerSchema.extend({
  owed_minor: minorAmountSchema,
  /** Received but not used by any invoice yet. */
  credit_minor: minorAmountSchema,
});
export type LearnerBalance = z.infer<typeof balanceSchema>;

export const feesPackPageSchema = z.object({
  institution_id: uuidV7Schema,
  currency: z.string().length(3),
  /** When these balances were right. Shown wherever they are used without internet. */
  as_of: z.iso.datetime({ offset: true }),
  /** Where the next page starts; null on the last one. */
  next: uuidV7Schema.nullable(),
  learners: z.array(balanceSchema),
});
export type FeesPackPage = z.infer<typeof feesPackPageSchema>;
export type FeesPack = FeesPackPage;
export const feesPackPageResponseSchema = compiled(apiEnvelopeSchema(feesPackPageSchema));

/** What a learner owes after money that is still waiting on this device. */
export function balanceAfter(balance: Pick<LearnerBalance, "owed_minor" | "credit_minor">, waitingMinor: number) {
  const owed = Math.max(0, balance.owed_minor - waitingMinor);
  return {
    owed_minor: owed,
    credit_minor: balance.credit_minor + Math.max(0, waitingMinor - balance.owed_minor),
  };
}

/** The part of a learner's account a device knows. */
export type KnownBalance = Pick<LearnerAccount, "currency" | "owed_minor" | "credit_minor"> & { as_of: string };

// ── Receipt numbers set aside for a device ───────────────────────────────────────────────────────

/** How many a device holds. Enough for a busy day without internet; it is topped up when connected. */
export const RECEIPTS_PER_DEVICE = 30;

/** When a number stops being right: its text may contain the year or the month. */
export const receiptValiditySchema = z.enum(["always", "year", "month"]);
export type ReceiptValidity = z.infer<typeof receiptValiditySchema>;

export function receiptValidity(format: Pick<NumberFormat, "pattern">): ReceiptValidity {
  if (format.pattern.includes("{MONTH}")) return "month";
  return /\{YEAR\}|\{YY\}/.test(format.pattern)
    ? "year"
    : "always";
}

/** Whether a number made for `reservedOn` may be used for money received on `date`. */
export function receiptFits(validity: ReceiptValidity, reservedOn: string, date: string): boolean {
  if (validity === "always") return true;
  const length = validity === "year"
    ? 4
    : 7;
  return reservedOn.slice(0, length) === date.slice(0, length);
}

const heldReceiptSchema = z.object({
  number: z.string(),
  reserved_on: isoDateSchema,
});
export type HeldReceipt = z.infer<typeof heldReceiptSchema>;

export const reserveReceiptsRequestSchema = z.object({
  institution_id: uuidV7Schema,
  device_id: uuidV7Schema,
  /** Numbers on receipts that wait to be sent: they are used, although the school does not know it yet. */
  in_use: z.array(z.string().min(1).max(80)).max(1000).default([]),
});
export const reserveReceiptsWithContextRequestSchema = reserveReceiptsRequestSchema.extend(billingContextSchema.shape);

export const heldReceiptsSchema = z.object({
  institution_id: uuidV7Schema,
  validity: receiptValiditySchema,
  /** Everything this device may still use, lowest first. */
  numbers: z.array(heldReceiptSchema),
});
export type HeldReceipts = z.infer<typeof heldReceiptsSchema>;
/** `added`: how many of them are new. */
export const reserveReceiptsResponseSchema = z.object({
  data: heldReceiptsSchema,
  added: z.number().int().nonnegative(),
});

export const releaseReceiptsRequestSchema = reserveReceiptsRequestSchema;
export const releaseReceiptsWithContextRequestSchema = reserveReceiptsWithContextRequestSchema;
export const releaseReceiptsResponseSchema = apiEnvelopeSchema(z.object({
  released: z.number().int().nonnegative(),
}));

export const reservedReceiptsQuerySchema = z.object({ institution_id: uuidV7Schema });
export const reservedReceiptsWithTenantQuerySchema = institutionScopeSchema;

/** Numbers without a payment, grouped by who holds them, so a gap in the receipts can be explained. */
export const unusedReceiptsSchema = z.array(z.object({
  user_id: uuidV7Schema,
  device_id: uuidV7Schema,
  reserved_on: isoDateSchema,
  /** On a device now, or given back and never to be used. */
  state: z.enum(["held", "released"]),
  numbers: z.array(z.string()),
}));
export type UnusedReceipts = z.infer<typeof unusedReceiptsSchema>;
export const unusedReceiptsResponseSchema = apiEnvelopeSchema(unusedReceiptsSchema);
/** With who reserved them, for the browser. Null: the person is no longer a member. */
export type NamedUnusedReceipts = (UnusedReceipts[number] & { user_name: string | null })[];
