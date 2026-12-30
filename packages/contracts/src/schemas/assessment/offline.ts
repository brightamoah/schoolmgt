import type { AssessmentSummary, MarkSheet } from "./assessments";
import { z } from "zod";
import { apiEnvelopeSchema, compiled, institutionScopeSchema, isoDateSchema, uuidV7Schema } from "../common";
import { assessmentActorSchema, assessmentSummarySchema, markSheetSchema, sheetLearnerSchema } from "./assessments";
import { markFlagSchema } from "./grading";

/** The most assessments a device keeps, newest first. */
export const OFFLINE_ASSESSMENTS = 120;

export const assessmentOfflineQuerySchema = z.object({ institution_id: uuidV7Schema });

export const assessmentOfflineWithTenantQuerySchema = z.object({
  ...institutionScopeSchema.shape,
  ...assessmentActorSchema.shape,
  today: isoDateSchema,
});

const offlineLearnerSchema = sheetLearnerSchema.omit({ score: true, flag: true, comment: true });

/**
 * What a device needs to enter marks without internet: this term's assessments of the subjects the person
 * teaches, and who is in those classes. `sheetFromPack` and `assessmentsFromPack` build the same answers
 * from it as the server gives; `newSheetFromPack` does it for an assessment the server does not have yet.
 */
export const assessmentPackSchema = z.object({
  institution_id: uuidV7Schema,
  /** Null before the school has a term. */
  academic_period_id: uuidV7Schema.nullable(),
  /** Each learner once, whatever the number of classes. */
  learners: z.array(offlineLearnerSchema),
  /** Every class the person teaches, also without assessments. */
  classes: z.array(z.object({
    class_group_id: uuidV7Schema,
    locked_reason: markSheetSchema.shape.locked_reason,
    /** Who is in it during the term, in the order of a sheet. */
    members: z.array(z.object({
      learner_id: uuidV7Schema,
      enrolled_on: isoDateSchema,
      left_on: isoDateSchema.nullable(),
    })),
  })),
  sheets: z.array(z.object({
    assessment: assessmentSummarySchema,
    version: z.number().int().positive(),
    marks: z.array(z.object({
      learner_id: uuidV7Schema,
      score: z.number().nullable(),
      flag: markFlagSchema.nullable(),
      comment: z.string().nullable(),
    })),
  })),
});
export type AssessmentPack = z.infer<typeof assessmentPackSchema>;

export const assessmentPackResponseSchema = compiled(apiEnvelopeSchema(assessmentPackSchema));

type PackSheet = Pick<AssessmentPack["sheets"][number], "assessment" | "version" | "marks">;

function buildSheet(pack: AssessmentPack, { assessment, version, marks }: PackSheet): MarkSheet | null {
  const classGroup = pack.classes.find(item => item.class_group_id === assessment.class_group_id);
  if (!classGroup) return null;
  const learners = new Map(pack.learners.map(learner => [learner.learner_id, learner]));
  const marksOf = new Map(marks.map(mark => [mark.learner_id, mark]));
  const { held_on: heldOn } = assessment;
  // The class on its date, or during the term without one. Somebody who left and came back counts once.
  const ids = new Set(classGroup.members
    .filter(item => !heldOn || (item.enrolled_on <= heldOn && (!item.left_on || item.left_on > heldOn)))
    .map(item => item.learner_id));
  return {
    assessment,
    version,
    editable: classGroup.locked_reason === null,
    locked_reason: classGroup.locked_reason,
    requires_reason: assessment.status === "published",
    learners: Array.from(ids).flatMap((id) => {
      const learner = learners.get(id);
      const mark = marksOf.get(id);
      return learner
        ? [
            {
              ...learner,
              score: mark?.score ?? null,
              flag: mark?.flag ?? null,
              comment: mark?.comment ?? null,
            },
          ]
        : [];
    }),
    corrections: [],
  };
}

/** One mark sheet as the server would answer, without its history; null when the device does not have it. */
export function sheetFromPack(pack: AssessmentPack, assessmentId: string): MarkSheet | null {
  const sheet = pack.sheets.find(item => item.assessment.id === assessmentId);
  return sheet
    ? buildSheet(pack, sheet)
    : null;
}

/** The empty sheet of an assessment made on this device; null when its class or term is not on the device. */
export function newSheetFromPack(pack: AssessmentPack, assessment: AssessmentSummary): MarkSheet | null {
  if (pack.academic_period_id !== assessment.academic_period_id) return null;
  const sheet = buildSheet(pack, { assessment, version: 1, marks: [] });
  return sheet && {
    ...sheet,
    assessment: { ...assessment, roster: sheet.learners.length },
  };
}

/** The list of a term as the server would answer; null when the device does not have that term. */
export function assessmentsFromPack(
  pack: AssessmentPack,
  filter: { academic_period_id: string; class_group_id?: string | undefined; course_id?: string | undefined },
): AssessmentSummary[] | null {
  if (pack.academic_period_id !== filter.academic_period_id) return null;
  return pack.sheets
    .map(sheet => sheet.assessment)
    .filter(item => (!filter.class_group_id || item.class_group_id === filter.class_group_id)
      && (!filter.course_id || item.course_id === filter.course_id));
}

/** The term a school is in: the one with today in it, else the last that started, else the first. */
export function currentTerm<T extends { sequence: number }>(
  terms: readonly T[],
  today: string,
  dates: (term: T) => { from: string; to: string },
): T | undefined {
  const sorted = [
    ...terms,
  ].sort((a, b) => a.sequence - b.sequence);
  return sorted.find(term => dates(term).from <= today && dates(term).to >= today)
    ?? sorted.findLast(term => dates(term).from <= today)
    ?? sorted[0];
}
