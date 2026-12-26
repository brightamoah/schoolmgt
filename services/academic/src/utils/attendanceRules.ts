import type { AttendanceStatus, MarkInput } from "@athena/contracts";
import type { MarkValues } from "../queries/attendance/registers";
import { REASON_STATUSES } from "@athena/contracts";

type ParsedMark = {
  learner_id: string;
  status: AttendanceStatus;
  reason: MarkValues["reason"];
  minutes_late: number | null;
  note: string | null;
};

/**
 * Drops details that do not belong to the mark: a reason only for lateness and absences, minutes
 * only for `late`. Keeps old data from lingering when a teacher flips absent → present.
 */
export function normaliseMark(mark: ParsedMark): MarkValues {
  return {
    learnerId: mark.learner_id,
    status: mark.status,
    reason: REASON_STATUSES.includes(mark.status)
      ? mark.reason
      : null,
    minutesLate: mark.status === "late"
      ? mark.minutes_late
      : null,
    note: mark.note,
  };
}

export type StatusChange = { learnerId: string; from: AttendanceStatus; to: AttendanceStatus };

/** Marks whose status changes compared with what is stored (new marks are not changes). */
export function statusChanges(
  existing: ReadonlyMap<string, AttendanceStatus>,
  marks: readonly MarkValues[],
): StatusChange[] {
  const changes: StatusChange[] = [];
  for (const mark of marks) {
    const from = existing.get(mark.learnerId);
    if (from !== undefined && from !== mark.status) changes.push({ learnerId: mark.learnerId, from, to: mark.status });
  }
  return changes;
}

/** Roster learners who would still have no mark after this save. */
export function unmarkedLearners(
  rosterIds: readonly string[],
  existing: ReadonlyMap<string, unknown>,
  marks: readonly Pick<MarkInput, "learner_id">[],
): string[] {
  const marked = new Set([
    ...existing.keys(),
    ...marks.map(mark => mark.learner_id),
  ]);
  return rosterIds.filter(id => !marked.has(id));
}
