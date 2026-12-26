import type { ComponentKind, MarkFlag } from "@athena/contracts";

type FlagColor = "warning" | "info" | "neutral";

/** Icon and semantic colour of each mark flag; `text` is spelled out so Tailwind sees it. */
export const markFlagUi: Record<MarkFlag, { icon: string; color: FlagColor; text: string }> = {
  absent: { icon: "i-lucide-user-x", color: "warning", text: "text-warning" },
  exempt: { icon: "i-lucide-shield-check", color: "info", text: "text-info" },
  incomplete: { icon: "i-lucide-hourglass", color: "neutral", text: "text-muted" },
};

export const componentKindIcon: Record<ComponentKind, string> = {
  class_work: "i-lucide-notebook-pen",
  homework: "i-lucide-house",
  project: "i-lucide-folder-kanban",
  test: "i-lucide-file-check",
  mid_term: "i-lucide-calendar-check",
  exam: "i-lucide-graduation-cap",
  practical: "i-lucide-flask-conical",
  other: "i-lucide-circle-dot",
};

/** A score or percentage with at most `digits` decimals, or an em dash. */
export function formatScore(value: number | null | undefined, locale: string, digits = 1): string {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(value);
}

/** Text colour for a grade: failing grades stand out, others stay quiet. */
export function gradeTextClass(isPass: boolean | null | undefined): string {
  if (isPass === false) return "text-error";
  return "text-highlighted";
}

/** The lowest score that passes, or `null` when no grade is a pass. */
export function gradePassMark(bands: readonly { min_score: number; is_pass: boolean }[]): number | null {
  const passes = bands.filter(band => band.is_pass).map(band => band.min_score);
  return passes.length > 0
    ? Math.min(...passes)
    : null;
}
