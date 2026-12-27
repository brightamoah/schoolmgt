import type { SelectMenuItem } from "@nuxt/ui";
import { catalogCodeSchema } from "@athena/contracts";

export type BatchValue = string | number | null;

/** One column of `<FormBatchModal>`. */
export interface BatchField {
  key: string;
  label: string;
  type?: "text" | "email" | "number" | "select" | "suggest";
  placeholder?: string;
  required?: boolean;
  maxlength?: number;
  /** Column width on wide screens, as a CSS grid track. */
  width?: string;
  min?: number;
  max?: number;
  step?: number;
  items?: SelectMenuItem[];
  /** For `suggest`: usual answers; anything else can be typed. */
  suggestions?: string[];
  /** What a new row starts with; a select needs one. */
  initial?: BatchValue;
}

export interface BatchRow {
  key: number;
  values: Record<string, BatchValue>;
}

export type BatchProblem = "required" | "invalid" | "email" | "repeated" | "taken";

const EMAIL = /^[^\s@]+@[^\s@][^\s.@]*\.[^\s@]+$/;

export function textOf(value: BatchValue | undefined): string {
  return String(value ?? "").trim();
}

/** A row nobody typed in; it is left out when saving. Prefilled choices do not count. */
export function isBlankRow(row: BatchRow, fields: BatchField[]): boolean {
  return fields.every(field => field.type === "select" || textOf(row.values[field.key]) === "");
}

/** The nearest code that is allowed: `KG1 A` → `KG1-A`. */
export function suggestCode(value: BatchValue | undefined): string {
  return textOf(value).toUpperCase().replace(/[^A-Z0-9._-]+/g, "-").replace(/^[._-]+|-+$/g, "") || "KG1-A";
}

/** Problems by row key and field key. Codes are compared in capitals, as they are stored. */
export function batchProblems(
  rows: BatchRow[],
  fields: BatchField[],
  taken: string[],
): Record<number, Record<string, BatchProblem>> {
  const used = new Set(taken.map(code => code.toUpperCase()));
  const seen = new Set<string>();
  const emails = new Set<string>();
  const problems: Record<number, Record<string, BatchProblem>> = {};

  for (const row of rows) {
    const found: Record<string, BatchProblem> = {};
    for (const field of fields) {
      const text = textOf(row.values[field.key]);
      if (field.required && text === "") {
        found[field.key] = "required";
      }
      else if (field.type === "email" && text) {
        const address = text.toLowerCase();
        if (!EMAIL.test(address)) found[field.key] = "email";
        else if (emails.has(address)) found[field.key] = "repeated";
        emails.add(address);
      }
    }
    const code = textOf(row.values["code"]).toUpperCase();
    if (code) {
      if (!catalogCodeSchema.safeParse(code).success) found["code"] = "invalid";
      else if (used.has(code)) found["code"] = "taken";
      else if (seen.has(code)) found["code"] = "repeated";
      seen.add(code);
    }
    if (Object.keys(found).length > 0) problems[row.key] = found;
  }
  return problems;
}

/** Splits text copied from a spreadsheet or a list into rows of cells; null for ordinary text. */
export function pastedCells(text: string): string[][] | null {
  const lines = text.split(/\r?\n/).filter(line => line.trim() !== "");
  if (lines.length < 2 && !text.includes("\t")) return null;
  return lines.map(line => line.split("\t").map(cell => cell.trim()));
}
