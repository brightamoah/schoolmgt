import type { ClassRegister, Mark, RegisterSession, RegisterSummary } from "@athena/contracts";
import type { ChangeKind, Reconciled } from "./queue";
import type { SheetChange, SheetConflict, SheetNow, SheetRules } from "./sheetChange";
import { summariseMarks } from "@athena/contracts";
import { createSheetKind, mergeSheet } from "./sheetChange";

export type Marks = Record<string, Mark>;

/** A register as somebody saved it on this device. */
export interface RegisterChange extends SheetChange<Mark> {
  institution_id: string;
  class_group_id: string;
  /** Only to name it in the list of changes. */
  class_name: string;
  date: string;
  session: RegisterSession;
}

export type RegisterConflict = SheetConflict<Mark>;

export function registerTarget(key: { class_group_id: string; date: string; session: RegisterSession }) {
  return `${key.class_group_id}:${key.date}:${key.session}`;
}

export function marksOf(register: ClassRegister): Marks {
  return Object.fromEntries(register.learners.flatMap(({ learner_id, mark }) => (mark
    ? [
        [learner_id, mark],
      ]
    : [])));
}

const rules: SheetRules<Mark> = {
  same(a, b) {
    if (!a || !b) return a === b;
    return a.status === b.status
      && a.reason === b.reason
      && a.minutes_late === b.minutes_late
      && (a.note || null) === (b.note || null);
  },
  corrects: (own, other) => own.status !== other?.status,
};

function registerNow(register: ClassRegister): SheetNow<Mark> {
  return {
    version: register.version,
    submitted: register.status === "submitted",
    marks: marksOf(register),
    learners: register.learners,
  };
}

export function mergeRegister(mine: RegisterChange, now: ClassRegister): Reconciled<RegisterChange, RegisterConflict> {
  return mergeSheet(mine, registerNow(now), rules);
}

/** The register as this person left it, on top of what the server or the device last knew. */
export function withRegisterChange(register: ClassRegister, change: Pick<RegisterChange, "marks" | "submit">): ClassRegister {
  return {
    ...register,
    status: change.submit || register.status === "submitted"
      ? "submitted"
      : "draft",
    learners: register.learners.map(learner => ({
      ...learner,
      mark: change.marks[learner.learner_id] ?? learner.mark,
    })),
  };
}

/** The same for one line of a day's list. */
export function withRegisterSummary(summary: RegisterSummary, change: Pick<RegisterChange, "marks" | "submit">): RegisterSummary {
  const marks = Object.values(change.marks);
  const totals = summariseMarks(marks.map(mark => mark.status));
  return {
    ...summary,
    status: change.submit || summary.status === "submitted"
      ? "submitted"
      : "draft",
    marked: marks.length,
    attended: totals.attended,
    late: totals.counts.late,
    absent: totals.unauthorised,
    authorised: totals.authorised,
  };
}

export type SavedRegister = { data: ClassRegister };

/** The queue's rules for registers. `load` asks the server for the register as it is now. */
export function createRegisterKind({ save, load }: {
  save: (body: Record<string, unknown>) => Promise<SavedRegister>;
  load: (key: Pick<RegisterChange, "institution_id" | "class_group_id" | "date" | "session">) => Promise<ClassRegister>;
}): ChangeKind<RegisterChange, SavedRegister, RegisterConflict> {
  return createSheetKind<Mark, RegisterChange, SavedRegister>({
    rules,
    stale: ["REGISTER_CHANGED", "LEARNER_NOT_IN_CLASS"],
    send: ({ base: _base, class_name: _name, marks, ...payload }, change) => save({
      ...payload,
      change,
      marks: Object.entries(marks).map(([learnerId, mark]) => ({ learner_id: learnerId, ...mark })),
    }),
    load: async ({ institution_id, class_group_id, date, session }) => ({
      data: await load({
        institution_id,
        class_group_id,
        date,
        session,
      }),
    }),
    now: answer => registerNow(answer.data),
  });
}
