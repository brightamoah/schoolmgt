import { z } from "zod";
import { apiEnvelopeSchema, institutionScopeSchema, isoDateSchema, tenantScopeSchema, uuidV7Schema } from "../common";

/** Mirrors `billing.number_kind`. */
export const numberKindSchema = z.enum(["invoice", "receipt"]);
export type NumberKind = z.infer<typeof numberKindSchema>;

/** Mirrors `billing.number_reset`: when counting starts again at 1. */
export const numberResetSchema = z.enum(["yearly", "never"]);
export type NumberReset = z.infer<typeof numberResetSchema>;

/** What a school can put in its numbers; everything else in the pattern is copied as it is. */
export const NUMBER_TOKENS = [
  "{CODE}",
  "{YEAR}",
  "{YY}",
  "{MONTH}",
  "{NUMBER}",
] as const;
export const MAX_NUMBER_PATTERN = 40;
export const MAX_NEXT_NUMBER = 99_999_999;

export type NumberPatternProblem = "number" | "characters" | "year";

/** Why a pattern cannot be used, or null when it can. */
export function numberPatternProblem(pattern: string, reset: NumberReset): NumberPatternProblem | null {
  if (pattern.split("{NUMBER}").length !== 2) return "number";
  const words = NUMBER_TOKENS.reduce((text, token) => text.replaceAll(token, ""), pattern);
  if (!/^[\w /.#-]*$/.test(words)) return "characters";
  // Without the year, the numbers of the second year would repeat those of the first.
  if (reset === "yearly" && !/\{YEAR\}|\{YY\}/.test(pattern)) return "year";
  return null;
}

/** `INV/{CODE}/{YEAR}/{NUMBER}` → `INV/LAPS/2026/00001`. `date` is `YYYY-MM-DD`. */
export function formatDocumentNumber(
  format: { pattern: string; digits: number },
  { code, date, sequence }: { code: string; date: string; sequence: number },
): string {
  const values: Record<(typeof NUMBER_TOKENS)[number], string> = {
    "{CODE}": code.trim().toUpperCase(),
    "{YEAR}": date.slice(0, 4),
    "{YY}": date.slice(2, 4),
    "{MONTH}": date.slice(5, 7),
    "{NUMBER}": String(sequence).padStart(format.digits, "0"),
  };
  return format.pattern.replace(/\{[A-Z]+\}/g, token => values[token as keyof typeof values] ?? token);
}

const formatFields = {
  pattern: z.string().trim().min(1).max(MAX_NUMBER_PATTERN),
  digits: z.number().int().min(1).max(8),
  reset: numberResetSchema,
};
export const numberFormatSchema = z.object(formatFields);
export type NumberFormat = z.infer<typeof numberFormatSchema>;

/** Used until a school saves its own. */
export const DEFAULT_NUMBER_FORMATS: Record<NumberKind, NumberFormat> = {
  invoice: { pattern: "INV/{CODE}/{YEAR}/{NUMBER}", digits: 5, reset: "yearly" },
  receipt: { pattern: "RCT/{CODE}/{YEAR}/{NUMBER}", digits: 5, reset: "yearly" },
};

const nextNumberSchema = z.number().int().min(1).max(MAX_NEXT_NUMBER);
export const numberingSchema = z.object({
  invoice: z.object({ ...formatFields, next_number: nextNumberSchema }),
  receipt: z.object({ ...formatFields, next_number: nextNumberSchema }),
});
export type Numbering = z.infer<typeof numberingSchema>;
export const numberingResponseSchema = apiEnvelopeSchema(numberingSchema);

const savedFormatSchema = z.object({
  ...formatFields,
  /** Null keeps counting where it is, also when invoices were issued while the form was open. */
  next_number: nextNumberSchema.nullable(),
}).refine(format => numberPatternProblem(format.pattern, format.reset) === null, {
  message: "Use {NUMBER} once, the year when counting starts again each year, and only letters, digits, spaces and / - _ . #",
  path: ["pattern"],
});
export const saveNumberingRequestSchema = z.object({
  institution_id: uuidV7Schema,
  invoice: savedFormatSchema,
  receipt: savedFormatSchema,
});
export type SaveNumberingRequest = z.infer<typeof saveNumberingRequestSchema>;

/** `institution_code` and `today` come from the portal, never from the browser. */
const numberingContext = {
  institution_code: z.string().min(1).max(24),
  today: isoDateSchema,
};
export const numberingQuerySchema = z.object({ institution_id: uuidV7Schema });
export const numberingWithTenantQuerySchema = institutionScopeSchema.extend({ today: isoDateSchema });
export const saveNumberingWithTenantRequestSchema = saveNumberingRequestSchema.extend({
  ...tenantScopeSchema.shape,
  ...numberingContext,
});
