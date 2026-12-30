import type { AssessmentSummary } from "@athena/contracts";

/** Opens the form of an assessment the school did not accept. */
export function unsentAssessmentPath({ id, academic_period_id }: Pick<AssessmentSummary, "id" | "academic_period_id">) {
  return {
    path: "/assessment",
    query: { term: academic_period_id, correct: id },
  };
}

/** How a change that the server does not have yet is marked in a list. */
export const unsentUi = {
  waiting: { color: "info", label: "offline.badge.waiting" },
  refused: { color: "error", label: "offline.badge.refused" },
  conflict: { color: "warning", label: "offline.badge.conflict" },
} as const;

/**
 * When a sheet is loaded again because its changes were sent, what somebody typed in the meantime stays.
 * A learner the server has something new for shows that instead, so nobody's entry is overwritten unseen.
 */
export function keepTyped<T>(typed: Record<string, T>, shown: Record<string, T>, loaded: Record<string, T>): Record<string, T> {
  const same = (a: T | undefined, b: T | undefined) => JSON.stringify(a) === JSON.stringify(b);
  const result = { ...loaded };
  for (const id of new Set([
    ...Object.keys(typed),
    ...Object.keys(shown),
  ])) {
    if (same(typed[id], shown[id]) || !same(loaded[id], shown[id])) continue;
    if (typed[id] === undefined) delete result[id];
    else result[id] = typed[id];
  }
  return result;
}
