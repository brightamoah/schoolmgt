import type { FeeAudience, FeeCategory } from "@athena/contracts";

export type FeeLineDraft = {
  /** Only for the list key; never sent. */
  key: string;
  category: FeeCategory;
  description: string;
  audience: FeeAudience;
  amount: number | null;
};

let nextKey = 0;

export function newFeeLine(): FeeLineDraft {
  return {
    key: `line-${nextKey++}`,
    category: "tuition",
    description: "",
    audience: "all",
    amount: null,
  };
}

export function feeLinesReady(lines: readonly FeeLineDraft[]): boolean {
  return lines.length > 0 && lines.every(line => line.description.trim() && line.amount);
}
