import type { AssessmentSummary, MarkFlag, MarkSheet } from "@athena/contracts";
import type { ChangeKind, Reconciled } from "./queue";
import type { SheetChange, SheetConflict, SheetNow, SheetRules } from "./sheetChange";
import { roundTo } from "@athena/contracts";
import { assessmentRecord } from "./assessmentChange";
import { createSheetKind, mergeSheet } from "./sheetChange";

/** What one learner got. Neither a score nor a flag means no mark, also when somebody removed it. */
export interface ScoreMark {
  score: number | null;
  flag: MarkFlag | null;
  comment: string | null;
}

/** The marks of one assessment as somebody saved them on this device. */
export interface MarksChange extends SheetChange<ScoreMark> {
  institution_id: string;
  assessment_id: string;
  /** Only to name it in the list of changes. */
  title: string;
  class_name: string;
  course_name: string;
}

export type MarksConflict = SheetConflict<ScoreMark>;

const isEmpty = (mark: ScoreMark | null | undefined) => !mark || (mark.score === null && mark.flag === null);

/** One entry per learner, so an empty one says that the mark was removed. */
export function scoresOf(sheet: MarkSheet): Record<string, ScoreMark> {
  return Object.fromEntries(sheet.learners.map(({ learner_id, score, flag, comment }) => [
    learner_id,
    { score, flag, comment },
  ]));
}

const rules: SheetRules<ScoreMark> = {
  same(a, b) {
    // Without a mark there is nothing to comment on.
    if (isEmpty(a) || isEmpty(b)) return isEmpty(a) && isEmpty(b);
    return a!.score === b!.score && a!.flag === b!.flag && (a!.comment || null) === (b!.comment || null);
  },
  corrects: (own, other) => !isEmpty(other) && (own.score !== other!.score || own.flag !== other!.flag),
};

function sheetNow(sheet: MarkSheet): SheetNow<ScoreMark> {
  return {
    version: sheet.version,
    submitted: sheet.assessment.status === "published",
    marks: scoresOf(sheet),
    learners: sheet.learners,
  };
}

export function mergeMarks(mine: MarksChange, now: MarkSheet): Reconciled<MarksChange, MarksConflict> {
  return mergeSheet(mine, sheetNow(now), rules);
}

/** The mark sheet as this person left it, on top of what the server or the device last knew. */
export function withMarksChange(sheet: MarkSheet, change: Pick<MarksChange, "marks" | "submit">): MarkSheet {
  const learners = sheet.learners.map(learner => ({
    ...learner,
    ...change.marks[learner.learner_id],
  }));
  return {
    ...sheet,
    learners,
    assessment: withMarksSummary(sheet.assessment, {
      submit: change.submit,
      marks: scoresOf({ ...sheet, learners }),
    }),
  };
}

/** The same for one line of the list of assessments. */
export function withMarksSummary(summary: AssessmentSummary, change: Pick<MarksChange, "marks" | "submit">): AssessmentSummary {
  const marks = Object.values(change.marks);
  const scores = marks.flatMap(mark => mark.score ?? []);
  return {
    ...summary,
    status: change.submit
      ? "published"
      : summary.status,
    marked: marks.filter(mark => !isEmpty(mark)).length,
    average_percent: scores.length === 0
      ? null
      : roundTo(scores.reduce((sum, score) => sum + score, 0) / scores.length / summary.max_score * 100, 1),
  };
}

export type SavedMarks = { data: MarkSheet };

/** The queue's rules for marks. `load` asks the server for the sheet as it is now. */
export function createMarksKind({ save, load }: {
  save: (assessmentId: string, body: Record<string, unknown>) => Promise<SavedMarks>;
  load: (key: Pick<MarksChange, "institution_id" | "assessment_id">) => Promise<SavedMarks>;
}): ChangeKind<MarksChange, SavedMarks, MarksConflict> {
  const kind = createSheetKind<ScoreMark, MarksChange, SavedMarks>({
    rules,
    stale: ["MARKS_CHANGED", "LEARNER_NOT_IN_CLASS"],
    send: (payload, change) => save(payload.assessment_id, {
      institution_id: payload.institution_id,
      version: payload.version,
      publish: payload.submit,
      correction_reason: payload.correction_reason,
      marks: Object.entries(payload.marks).map(([learnerId, mark]) => ({ learner_id: learnerId, ...mark })),
      change,
    }),
    load,
    now: answer => sheetNow(answer.data),
  });
  return {
    ...kind,
    needs: payload => assessmentRecord(payload.assessment_id),
  };
}
