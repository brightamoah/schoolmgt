import type { MarkFlag } from "@athena/contracts";
import type { MarkRowValues } from "../queries/assessment/assessments";
import { markProblem } from "@athena/contracts";

type SheetEntry = {
  learner_id: string;
  score: number | null;
  flag: MarkFlag | null;
  comment: string | null;
};

export type StoredMark = { score: number | null; flag: MarkFlag | null };

/** Entries with a score or flag are saved; entries with neither remove the learner's mark. */
export function splitSheetEntries(entries: readonly SheetEntry[]): { upserts: MarkRowValues[]; removals: string[] } {
  const upserts: MarkRowValues[] = [];
  const removals: string[] = [];
  for (const entry of entries) {
    if (entry.score === null && entry.flag === null) {
      removals.push(entry.learner_id);
      continue;
    }
    upserts.push({
      learnerId: entry.learner_id,
      score: entry.score,
      flag: entry.flag,
      comment: entry.comment,
    });
  }
  return { upserts, removals };
}

/** Whether every saved mark is a valid score (0..max) or a flag. */
export function marksValid(upserts: readonly MarkRowValues[], maxScore: number): boolean {
  return upserts.every(mark => markProblem(mark.score, mark.flag, maxScore) === null);
}

export type MarkChange = { learnerId: string; from: StoredMark; to: StoredMark };

/** Stored marks whose score or flag changes (comments are not changes; new marks are not either). */
export function markChanges(stored: ReadonlyMap<string, StoredMark>, upserts: readonly MarkRowValues[]): MarkChange[] {
  const changes: MarkChange[] = [];
  for (const mark of upserts) {
    const from = stored.get(mark.learnerId);
    if (!from) continue;
    if (from.score !== mark.score || from.flag !== mark.flag) {
      changes.push({
        learnerId: mark.learnerId,
        from,
        to: { score: mark.score, flag: mark.flag },
      });
    }
  }
  return changes;
}

/** Roster learners who would have no mark after this save. */
export function unmarkedAfterSave(
  rosterIds: readonly string[],
  stored: ReadonlyMap<string, unknown>,
  upserts: readonly Pick<MarkRowValues, "learnerId">[],
  removals: readonly string[],
): string[] {
  const marked = new Set([
    ...stored.keys(),
    ...upserts.map(mark => mark.learnerId),
  ]);
  for (const learnerId of removals) marked.delete(learnerId);
  return rosterIds.filter(id => !marked.has(id));
}
