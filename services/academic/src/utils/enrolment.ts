import type { DbClient } from "@athena/database";
import type { EnrolmentProblem } from "./enrolmentRules";
import { findProgramme } from "../queries/academic/programmes";
import { findYearHeader } from "../queries/academic/years";
import {
  countActiveInClass,
  insertEnrolments,
  learnersEnrolledInYear,
  lockClass,
} from "../queries/student/enrolments";
import { findLearnersByIds } from "../queries/student/learners";
import { enrolmentProblem, today } from "./enrolmentRules";
import { academicErrors, studentErrors, unprocessable } from "./errors";

const problemErrors: Record<EnrolmentProblem, () => Error> = {
  INVALID_REFERENCE: () =>
    unprocessable("INVALID_REFERENCE", "The selected class does not belong to this institution."),
  YEAR_CLOSED: academicErrors.yearClosed,
  CLASS_ARCHIVED: studentErrors.classArchived,
  LEARNER_NOT_ACTIVE: studentErrors.learnerNotActive,
  ALREADY_ENROLLED: studentErrors.alreadyEnrolled,
  CLASS_FULL: studentErrors.classFull,
};

export type PlaceLearnersInput = {
  institutionId: string;
  classGroupId: string;
  learnerIds: string[];
  /** Elective or course of study; defaults to the class's programme. */
  programmeId?: string | null;
  enrolledOn?: string | null;
  overrideCapacity: boolean;
};

/**
 * Enrols learners into a class inside the caller's transaction. Locks the class row so the
 * capacity check and the inserts cannot be raced by another enrolment into the same class.
 */
export async function placeLearners(db: DbClient, tenantId: string, input: PlaceLearnersInput) {
  const classGroup = await lockClass(db, tenantId, input.classGroupId);
  const year = classGroup
    ? await findYearHeader(db, tenantId, classGroup.academicYearId)
    : null;

  const learnerRows = await findLearnersByIds(db, tenantId, input.learnerIds);
  if (learnerRows.length !== input.learnerIds.length) throw studentErrors.learnerNotFound();

  const enrolled = classGroup
    ? await learnersEnrolledInYear(db, tenantId, classGroup.academicYearId, input.learnerIds)
    : new Set<string>();
  const activeInClass = classGroup
    ? await countActiveInClass(db, tenantId, classGroup.id)
    : 0;

  const problem = enrolmentProblem({
    institutionId: input.institutionId,
    classGroup,
    year,
    learners: learnerRows.map(row => ({
      institutionId: row.institutionId,
      status: row.status,
      enrolledInYear: enrolled.has(row.id),
    })),
    activeInClass,
    overrideCapacity: input.overrideCapacity,
  });
  if (problem) throw problemErrors[problem]();
  if (!classGroup) throw problemErrors.INVALID_REFERENCE();

  let programmeId = classGroup.programmeId;
  if (input.programmeId) {
    const programme = await findProgramme(db, tenantId, input.programmeId);
    if (!programme || programme.institutionId !== input.institutionId) {
      throw unprocessable("INVALID_REFERENCE", "The selected programme does not belong to this institution.");
    }
    programmeId = programme.id;
  }

  return insertEnrolments(
    db,
    input.learnerIds.map(learnerId => ({
      tenantId,
      institutionId: input.institutionId,
      learnerId,
      academicYearId: classGroup.academicYearId,
      classGroupId: classGroup.id,
      educationLevelId: classGroup.levelId,
      programmeId,
      enrolledOn: input.enrolledOn ?? today(),
    })),
  );
}
