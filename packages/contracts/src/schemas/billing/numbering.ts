import { z } from "zod";
import { apiEnvelopeSchema, institutionScopeSchema, isoDateSchema, tenantScopeSchema, uuidV7Schema } from "../common";

/** Mirrors `billing.number_kind`. */
export const numberKindSchema = z.enum([
  "admission",
  "application",
  "staff",
  "invoice",
  "receipt",
]);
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
export type NumberToken = (typeof NUMBER_TOKENS)[number];
export const MAX_NUMBER_PATTERN = 40;
export const MAX_NEXT_NUMBER = 99_999_999;

export type NumberPatternProblem = "number" | "characters" | "admission" | "year";

export type NumberPatternPart
  = | { id: string; kind: "token"; value: NumberToken }
    | { id: string; kind: "text"; value: string };

const TOKEN_SET = new Set<string>(NUMBER_TOKENS);
const TOKEN_SPLIT_RE = /(\{CODE\}|\{YEAR\}|\{YY\}|\{MONTH\}|\{NUMBER\})/;
const SEPARATORS = ["/", "-", ".", "_", " "] as const;

/** Picks the separator character already used between segments of `pattern`, or `""` when none is used. */
export function detectNumberPatternSeparator(pattern: string): string {
  if (!pattern.trim()) return "/";
  const gaps = pattern.split(TOKEN_SPLIT_RE).filter(part => !TOKEN_SET.has(part));
  let best = "";
  let bestCount = 0;
  for (const sep of SEPARATORS) {
    let count = 0;
    for (const gap of gaps) {
      if (gap === sep) count += 2;
      else if (gap.startsWith(sep) || gap.endsWith(sep)) count += 1;
    }
    if (count > bestCount) {
      best = sep;
      bestCount = count;
    }
  }
  return best;
}

/** Splits a pattern into ordered draggable parts (tokens and literal text segments). */
export function parseNumberPatternParts(pattern: string): { parts: NumberPatternPart[]; separator: string } {
  const separator = detectNumberPatternSeparator(pattern);
  const parts: NumberPatternPart[] = [];
  const counts = new Map<string, number>();

  for (const chunk of pattern.split(TOKEN_SPLIT_RE)) {
    if (!chunk) continue;
    if (TOKEN_SET.has(chunk)) {
      const seen = (counts.get(chunk) ?? 0) + 1;
      counts.set(chunk, seen);
      parts.push({
        id: seen === 1
          ? chunk
          : `${chunk}:${seen}`,
        kind: "token",
        value: chunk as NumberToken,
      });
      continue;
    }
    const literals = separator
      ? chunk.split(separator).filter(Boolean)
      : [chunk];
    for (const literal of literals) {
      const seen = (counts.get(`text:${literal}`) ?? 0) + 1;
      counts.set(`text:${literal}`, seen);
      parts.push({
        id: `text:${literal}:${seen}`,
        kind: "text",
        value: literal,
      });
    }
  }
  return { parts, separator };
}

/** Joins draggable parts back into a pattern string. */
export function buildNumberPattern(parts: readonly NumberPatternPart[], separator: string): string {
  return parts.map(part => part.value).join(separator);
}

/** Moves the part at `from` to `to` and returns the rebuilt pattern. */
export function moveNumberPatternPart(pattern: string, from: number, to: number): string {
  const { parts, separator } = parseNumberPatternParts(pattern);
  if (from === to || from < 0 || to < 0 || from >= parts.length || to >= parts.length) return pattern;
  const next = [...parts];
  const [moved] = next.splice(from, 1);
  if (!moved) return pattern;
  next.splice(to, 0, moved);
  return buildNumberPattern(next, separator);
}

/** Inserts `token` at `index` (or right before `{NUMBER}` when omitted) without exceeding `MAX_NUMBER_PATTERN`. */
export function insertNumberPatternToken(pattern: string, token: NumberToken, index?: number): string {
  if (pattern.includes(token)) return pattern;
  const { parts, separator } = parseNumberPatternParts(pattern);
  const numberIndex = parts.findIndex(part => part.kind === "token" && part.value === "{NUMBER}");
  const target = index === undefined
    ? (numberIndex === -1
        ? parts.length
        : numberIndex)
    : Math.max(0, Math.min(index, parts.length));
  const next = [...parts];
  next.splice(target, 0, { id: token, kind: "token", value: token });
  const built = buildNumberPattern(next, separator);
  return built.length <= MAX_NUMBER_PATTERN
    ? built
    : pattern;
}

/** Removes the part at `index` (except `{NUMBER}`, which every pattern requires). */
export function removeNumberPatternPart(pattern: string, index: number): string {
  const { parts, separator } = parseNumberPatternParts(pattern);
  const target = parts[index];
  if (!target || (target.kind === "token" && target.value === "{NUMBER}")) return pattern;
  const next = parts.filter((_, current) => current !== index);
  return buildNumberPattern(next, separator);
}

/** Why a pattern cannot be used, or null when it can. */
export function numberPatternProblem(pattern: string, reset: NumberReset, kind?: NumberKind): NumberPatternProblem | null {
  if (pattern.split("{NUMBER}").length !== 2) return "number";
  const words = NUMBER_TOKENS.reduce((text, token) => text.replaceAll(token, ""), pattern);
  if (!/^[\w /.#-]*$/.test(words)) return "characters";
  // The same rule as for admission numbers people type, or the learner could not be edited afterwards.
  if (kind === "admission" && !/^[a-z0-9{][\w/.{}-]*$/i.test(pattern)) return "admission";
  // Without the year, the numbers of the second year would repeat those of the first.
  if (reset === "yearly" && !/\{YEAR\}|\{YY\}/.test(pattern)) return "year";
  return null;
}

/** `INV/{CODE}/{YEAR}/{NUMBER}` → `INV/LAPS/2026/00001`. `date` is `YYYY-MM-DD`. */
export function formatDocumentNumber(
  format: { pattern: string; digits: number },
  { code, date, sequence }: { code: string; date: string; sequence: number },
): string {
  const values: Record<NumberToken, string> = {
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
  admission: { pattern: "{CODE}/{YEAR}/{NUMBER}", digits: 4, reset: "yearly" },
  application: { pattern: "APP/{CODE}/{YEAR}/{NUMBER}", digits: 4, reset: "yearly" },
  staff: { pattern: "STF/{CODE}/{YEAR}/{NUMBER}", digits: 4, reset: "yearly" },
  invoice: { pattern: "INV/{CODE}/{YEAR}/{NUMBER}", digits: 5, reset: "yearly" },
  receipt: { pattern: "RCT/{CODE}/{YEAR}/{NUMBER}", digits: 5, reset: "yearly" },
};

const nextNumberSchema = z.number().int().min(1).max(MAX_NEXT_NUMBER);
const kindNumberingSchema = z.object({ ...formatFields, next_number: nextNumberSchema });
export type KindNumbering = z.infer<typeof kindNumberingSchema>;

export const numberingSchema = z.object({
  admission: kindNumberingSchema,
  application: kindNumberingSchema,
  staff: kindNumberingSchema,
  invoice: kindNumberingSchema,
  receipt: kindNumberingSchema,
});
export type Numbering = z.infer<typeof numberingSchema>;
export const numberingResponseSchema = apiEnvelopeSchema(numberingSchema);

function savedFormatSchema(kind: NumberKind) {
  return z.object({
    ...formatFields,
    // Admission numbers are kept in capitals, like the ones people type.
    pattern: kind === "admission"
      ? formatFields.pattern.toUpperCase()
      : formatFields.pattern,
    /** Null keeps counting where it is, also when records were created while the form was open. */
    next_number: nextNumberSchema.nullable(),
  }).refine(format => numberPatternProblem(format.pattern, format.reset, kind) === null, {
    message: "Use {NUMBER} once, the year when counting starts again each year, and only letters, digits, spaces and / - _ . #",
    path: ["pattern"],
  });
}

const saveNumberingFields = {
  institution_id: uuidV7Schema,
  admission: savedFormatSchema("admission").optional(),
  application: savedFormatSchema("application").optional(),
  staff: savedFormatSchema("staff").optional(),
  invoice: savedFormatSchema("invoice").optional(),
  receipt: savedFormatSchema("receipt").optional(),
};

function hasAtLeastOneKind(value: Partial<Record<NumberKind, unknown>>): boolean {
  return numberKindSchema.options.some(kind => value[kind] !== undefined);
}

export const saveNumberingRequestSchema = z.object(saveNumberingFields).refine(
  hasAtLeastOneKind,
  { message: "Choose at least one numbering format to save." },
);
export type SaveNumberingRequest = z.infer<typeof saveNumberingRequestSchema>;

/** `institution_code` and `today` come from the portal, never from the browser. */
const numberingContext = {
  institution_code: z.string().min(1).max(24),
  today: isoDateSchema,
};
export const numberingQuerySchema = z.object({ institution_id: uuidV7Schema });
export const numberingWithTenantQuerySchema = institutionScopeSchema.extend({ today: isoDateSchema });
export const saveNumberingWithTenantRequestSchema = z.object({
  ...saveNumberingFields,
  ...tenantScopeSchema.shape,
  ...numberingContext,
}).refine(
  hasAtLeastOneKind,
  { message: "Choose at least one numbering format to save." },
);
