import type { DeviceChange } from "@athena/contracts";
import type { ChangeKind, Reconciled } from "./queue";

/**
 * A list with one entry per learner that somebody saved on this device: the marks of a register or of an
 * assessment. `M` is one entry.
 */
export interface SheetChange<M> {
  /** Hands it in: submits a register or publishes an assessment. */
  submit: boolean;
  correction_reason: string | null;
  marks: Record<string, M>;
  /** The version and entries on the server that this person started from. */
  version: number;
  base: Record<string, M>;
}

/** Entries two people set differently, for a person to choose. */
export interface SheetConflict<M> {
  version: number;
  /** Already submitted or published, so a change needs a reason. */
  submitted: boolean;
  theirs: Record<string, M>;
  /** Everything both people changed without getting in each other's way. */
  merged: Record<string, M>;
  learners: { learner_id: string; name: string; mine: M | null; theirs: M | null }[];
}

type PersonName = { learner_id: string; first_name: string; preferred_name: string | null; last_name: string };

/** The sheet as it is on the server now. */
export interface SheetNow<M> {
  version: number;
  submitted: boolean;
  marks: Record<string, M>;
  learners: readonly PersonName[];
}

export interface SheetRules<M> {
  same: (a: M | undefined, b: M | undefined) => boolean;
  /** Whether replacing `other` in a sheet that was handed in is a correction, which has to be explained. */
  corrects: (own: M, other: M | undefined) => boolean;
}

/**
 * Joins what this person changed with how the sheet is now. Only learners both people changed differently
 * need a choice. In a sheet that was handed in that is every correction, because each needs a reason.
 */
export function mergeSheet<M, P extends SheetChange<M>>(
  mine: P,
  now: SheetNow<M>,
  { same, corrects }: SheetRules<M>,
): Reconciled<P, SheetConflict<M>> {
  const merged: Record<string, M> = {};
  const learners: SheetConflict<M>["learners"] = [];

  // Learners who left the class in the meantime have no place in the sheet any more.
  for (const learner of now.learners) {
    const id = learner.learner_id;
    const [own, base, other] = [mine.marks[id], mine.base[id], now.marks[id]];
    if (!own || same(own, base) || same(own, other)) {
      const mark = other ?? own;
      if (mark) merged[id] = mark;
      continue;
    }
    const needsReason = now.submitted && !mine.correction_reason && corrects(own, other);
    if (same(base, other) && !needsReason) {
      merged[id] = own;
      continue;
    }
    if (other) merged[id] = other;
    learners.push({
      learner_id: id,
      name: `${learner.preferred_name || learner.first_name} ${learner.last_name}`,
      mine: own,
      theirs: other ?? null,
    });
  }

  if (learners.length > 0) {
    return {
      conflict: {
        version: now.version,
        submitted: now.submitted,
        theirs: now.marks,
        merged,
        learners,
      },
    };
  }
  return {
    payload: {
      ...mine,
      version: now.version,
      base: now.marks,
      marks: merged,
      submit: mine.submit && !now.submitted,
    },
  };
}

/** The change after a person chose, per learner, whose entry is right. */
export function resolveSheet<M, P extends SheetChange<M>>(
  mine: P,
  conflict: SheetConflict<M>,
  keepMine: ReadonlySet<string>,
  reason: string | null,
): P {
  const marks = { ...conflict.merged };
  for (const learner of conflict.learners) {
    if (keepMine.has(learner.learner_id) && learner.mine) marks[learner.learner_id] = learner.mine;
  }
  return {
    ...mine,
    version: conflict.version,
    base: conflict.theirs,
    marks,
    submit: mine.submit && !conflict.submitted,
    correction_reason: reason ?? mine.correction_reason,
  };
}

/** The queue's rules for one kind of sheet. */
export function createSheetKind<M, P extends SheetChange<M>, R>({ rules, stale, send, load, now }: {
  rules: SheetRules<M>;
  /** Refusals that only mean the sheet changed in the meantime. */
  stale: readonly string[];
  send: (payload: P, change: DeviceChange) => Promise<R>;
  /** Asks the server for the sheet as it is now. */
  load: (payload: P) => Promise<R>;
  now: (answer: R) => SheetNow<M>;
}): ChangeKind<P, R, SheetConflict<M>> {
  return {
    send,
    combine: (earlier, later) => (earlier.correction_reason || later.correction_reason
      // Each correction keeps its own reason.
      ? null
      : {
          ...later,
          version: earlier.version,
          base: earlier.base,
          submit: earlier.submit || later.submit,
        }),
    async reconcile(payload, code) {
      return stale.includes(code)
        ? mergeSheet(payload, now(await load(payload)), rules)
        : null;
    },
    rebase: (next, before, after) => ({
      ...next,
      marks: Object.fromEntries(Object.entries({
        ...after.marks,
        ...next.marks,
      }).map(([id, mark]) => [
        id,
        rules.same(mark, before.marks[id])
          ? after.marks[id] ?? mark
          : mark,
      ])),
    }),
    follow: (next, sent, result) => mergeSheet({ ...next, base: sent.marks }, now(result), rules),
  };
}
