import type { ClassStatus, EnrolmentEndStatus, LearnerStatus, PeriodStatus } from "@athena/contracts";
import { enrolmentStatusForLeaving, isLeavingStatus } from "@athena/contracts";

export type EnrolmentProblem
  = | "INVALID_REFERENCE"
    | "YEAR_CLOSED"
    | "CLASS_ARCHIVED"
    | "LEARNER_NOT_ACTIVE"
    | "ALREADY_ENROLLED"
    | "CLASS_FULL";

export type EnrolmentCheck = {
  institutionId: string;
  classGroup: { institutionId: string; status: ClassStatus; capacity: number | null } | null;
  year: { institutionId: string; status: PeriodStatus } | null;
  learners: { institutionId: string; status: LearnerStatus; enrolledInYear: boolean }[];
  /** Learners already actively enrolled in the class. */
  activeInClass: number;
  overrideCapacity: boolean;
};

/** True when adding `adding` learners would take the class past its capacity. */
export function isClassFull(capacity: number | null, activeInClass: number, adding: number): boolean {
  return capacity !== null && activeInClass + adding > capacity;
}

/**
 * Why learners cannot be placed in a class, or `null` when they can. The class and its year must
 * belong to the institution, the year must be open, the class active, each learner current and not
 * already enrolled for that year, and the class must have room unless capacity is overridden.
 */
export function enrolmentProblem(check: EnrolmentCheck): EnrolmentProblem | null {
  const { classGroup, year } = check;
  if (!classGroup || classGroup.institutionId !== check.institutionId) return "INVALID_REFERENCE";
  if (!year || year.institutionId !== check.institutionId) return "INVALID_REFERENCE";
  if (year.status === "closed") return "YEAR_CLOSED";
  if (classGroup.status !== "active") return "CLASS_ARCHIVED";

  for (const learner of check.learners) {
    if (learner.institutionId !== check.institutionId) return "INVALID_REFERENCE";
    if (isLeavingStatus(learner.status)) return "LEARNER_NOT_ACTIVE";
    if (learner.enrolledInYear) return "ALREADY_ENROLLED";
  }

  if (!check.overrideCapacity && isClassFull(classGroup.capacity, check.activeInClass, check.learners.length)) {
    return "CLASS_FULL";
  }
  return null;
}

export type StatusChangePlan = {
  /** New `left_on` of the learner: the effective date when leaving, `null` when (re)joining. */
  leftOn: string | null;
  /** How to close the active enrolments, or `null` to keep them. */
  closeEnrolmentsAs: EnrolmentEndStatus | null;
};

/**
 * What a status change does. Leaving statuses record the leaving date and close the active
 * enrolment (graduated → completed, transferred → transferred, withdrawn/deceased → withdrawn);
 * returning to `active` or `suspended` clears the leaving date. Returns `null` when the status is
 * unchanged or the date is before admission.
 */
export function planStatusChange(
  learner: { status: LearnerStatus; admissionDate: string },
  next: LearnerStatus,
  effectiveOn: string,
): StatusChangePlan | "STATUS_UNCHANGED" | "INVALID_DATE" {
  if (learner.status === next) return "STATUS_UNCHANGED";
  if (!isLeavingStatus(next)) return { leftOn: null, closeEnrolmentsAs: null };
  if (effectiveOn < learner.admissionDate) return "INVALID_DATE";
  return {
    leftOn: effectiveOn,
    closeEnrolmentsAs: enrolmentStatusForLeaving(next),
  };
}

/** Today's date (`YYYY-MM-DD`, UTC). */
export function today(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}
