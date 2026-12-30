import type { AssessmentSummary, DeviceChange } from "@athena/contracts";
import type { ChangeKind } from "./queue";

/** An assessment somebody added on this device. Its ID is made here, so it can be marked before the server has it. */
export interface AssessmentChange {
  /** As the list and the mark sheet show it until the server answers. */
  assessment: AssessmentSummary;
}

export type SavedAssessment = { data: AssessmentSummary };

/** Marks wait for the change with this record. */
export const assessmentRecord = (assessmentId: string) => `assessment:${assessmentId}`;

/** The queue's rules for new assessments. Nobody else knows them yet, so there are no conflicts. */
export function createAssessmentKind(
  save: (body: Record<string, unknown>) => Promise<SavedAssessment>,
): ChangeKind<AssessmentChange, SavedAssessment, never> {
  return {
    send: ({ assessment }, change: DeviceChange) => save({
      id: assessment.id,
      institution_id: assessment.institution_id,
      class_group_id: assessment.class_group_id,
      course_id: assessment.course_id,
      academic_period_id: assessment.academic_period_id,
      component_id: assessment.component_id,
      title: assessment.title,
      max_score: assessment.max_score,
      held_on: assessment.held_on,
      change,
    }),
    combine: (_earlier, later) => later,
    reconcile: async () => null,
    follow: payload => ({ payload }),
  };
}
