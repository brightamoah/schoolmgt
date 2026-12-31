import { HTTPError } from "nitro";

type PgLikeError = { code?: unknown; cause?: unknown };

/** Walks the error and its `cause` chain (Drizzle wraps driver errors) looking for a SQLSTATE. */
function hasPgCode(error: unknown, sqlState: string, depth = 0): boolean {
  if (!error || typeof error !== "object" || depth > 5) return false;
  const { code, cause } = error as PgLikeError;
  return code === sqlState || hasPgCode(cause, sqlState, depth + 1);
}

/** Postgres `23505` (unique violation), directly or wrapped in Drizzle's `DrizzleQueryError.cause`. */
export function isUniqueViolation(error: unknown): boolean {
  return hasPgCode(error, "23505");
}

/**
 * A row that others still point to, directly or wrapped: `23503` (foreign key violation), or `23001`
 * (restrict violation), which PostgreSQL 18 reports for `on delete restrict`.
 */
export function isForeignKeyViolation(error: unknown): boolean {
  return hasPgCode(error, "23503") || hasPgCode(error, "23001");
}

export function notFound(code: string, message: string) {
  return new HTTPError({ status: 404, statusText: code, message });
}

/** `params` fill in the portal's translated message: names, ISO dates, or lists of `RecordUse`. */
export function conflict(code: string, message: string, params?: Record<string, string | string[]>) {
  return new HTTPError({
    status: 409,
    statusText: code,
    message,
    ...(params
      ? {
          data: { params },
        }
      : {}),
  });
}

export function forbidden(code: string, message: string) {
  return new HTTPError({ status: 403, statusText: code, message });
}

export function unprocessable(code: string, message: string) {
  return new HTTPError({ status: 422, statusText: code, message });
}

export const academicErrors = {
  yearNotFound: () => notFound("YEAR_NOT_FOUND", "The academic year was not found."),
  periodNotFound: () => notFound("PERIOD_NOT_FOUND", "The academic period was not found."),
  levelNotFound: () => notFound("LEVEL_NOT_FOUND", "The education level was not found."),
  programmeNotFound: () => notFound("PROGRAMME_NOT_FOUND", "The programme was not found."),
  courseNotFound: () => notFound("COURSE_NOT_FOUND", "The course or subject was not found."),
  classNotFound: () => notFound("CLASS_NOT_FOUND", "The class was not found."),
  teacherNotFound: () => notFound("TEACHER_NOT_FOUND", "This person is not on the list of teachers."),
  courseInUse: () => conflict("COURSE_IN_USE", "Lessons, marks or results use this subject. Archive it instead."),
  codeTaken: () => conflict("CODE_TAKEN", "This code is already used. Choose a different code."),
  yearNameTaken: () =>
    conflict("YEAR_NAME_TAKEN", "An academic year with this name already exists for this institution."),
  yearStarted: (name: string) =>
    conflict("YEAR_STARTED", "Only a year that has not started can be deleted.", { name }),
  periodStarted: (name: string) =>
    conflict("PERIOD_STARTED", "Only a period that has not started can be deleted.", { name }),
  nothingToCopy: () => conflict("NO_CLASSES_TO_COPY", "Every class of that year already exists in the new year."),
  yearClosed: () => conflict("YEAR_CLOSED", "This academic year is closed and can no longer be changed."),
  invalidStatusChange: () =>
    conflict(
      "INVALID_STATUS_CHANGE",
      "This status change is not allowed. Planned items can be activated and active items can be closed.",
    ),
};

/** The table each kind of record lives in, for saying what still uses something. */
const usesByTable: Record<string, string> = {
  academic_years: "years",
  applications: "applications",
  assessments: "assessments",
  class_groups: "classes",
  components: "assessments",
  enrolments: "learners",
  fee_structure_levels: "fees",
  fee_structures: "fees",
  intake_levels: "intakes",
  intakes: "intakes",
  invoices: "invoices",
  learners: "learners",
  payments: "payments",
  registers: "registers",
  report_remarks: "remarks",
  result_publications: "results",
  subject_results: "results",
  timetable_entries: "lessons",
};

function violatingTable(error: unknown, depth = 0): string | null {
  if (!error || typeof error !== "object" || depth > 5) return null;
  const { table_name: tableName, cause } = error as { table_name?: unknown; cause?: unknown };
  return typeof tableName === "string"
    ? tableName
    : violatingTable(cause, depth + 1);
}

/** What still points to a record whose deletion the database refused. */
export function inUseBy(error: unknown): string {
  return usesByTable[violatingTable(error) ?? ""] ?? "other";
}

/** `uses` are keys of `recordUses` in the portal's locale files. */
export function recordInUse(uses: string[]) {
  return conflict("IN_USE", "Other records still use this, so it cannot be deleted.", { uses });
}

/** Refuses a list of new entries when some of their codes are already used, and says which. */
export function assertCodesFree(taken: string[]): void {
  if (taken.length === 0) return;
  throw conflict("CODES_TAKEN", `These codes are already used: ${taken.join(", ")}.`, { codes: taken });
}

/** Re-throws a unique violation as the given HTTP error; any other error is re-thrown unchanged. */
export function rethrowUnique(error: unknown, toHttpError: () => Error): never {
  if (isUniqueViolation(error)) throw toHttpError();
  throw error;
}

type PgConstraintError = { constraint_name?: unknown; constraint?: unknown; cause?: unknown };

/** The violated constraint's name, from the error or its `cause` chain (postgres-js `constraint_name`). */
export function violatedConstraint(error: unknown, depth = 0): string | null {
  if (!error || typeof error !== "object" || depth > 5) return null;
  const { constraint_name: constraintName, constraint, cause } = error as PgConstraintError;
  if (typeof constraintName === "string") return constraintName;
  if (typeof constraint === "string") return constraint;
  return violatedConstraint(cause, depth + 1);
}

export const studentErrors = {
  learnerNotFound: () => notFound("LEARNER_NOT_FOUND", "The learner was not found."),
  learnerChanged: () =>
    conflict("LEARNER_CHANGED", "Someone else changed this learner while you were working. Load the record again."),
  guardianChanged: () =>
    conflict("GUARDIAN_CHANGED", "Someone else changed this guardian while you were working. Load the record again."),
  guardianNotFound: () => notFound("GUARDIAN_NOT_FOUND", "The guardian was not found."),
  accessAlreadyLinked: () => conflict("ACCESS_ALREADY_LINKED", "This record or account is already linked to someone else."),
  enrolmentNotFound: () => notFound("ENROLMENT_NOT_FOUND", "The enrolment was not found."),
  houseNotFound: () => notFound("HOUSE_NOT_FOUND", "The house was not found."),
  admissionNumberTaken: () =>
    conflict("ADMISSION_NUMBER_TAKEN", "Another learner already has this admission number."),
  admissionNumberUnavailable: () =>
    conflict("ADMISSION_NUMBER_UNAVAILABLE", "An admission number could not be generated. Enter one yourself."),
  guardianAlreadyLinked: () => conflict("GUARDIAN_ALREADY_LINKED", "This guardian is already linked to the learner."),
  alreadyEnrolled: () =>
    conflict("ALREADY_ENROLLED", "The learner already has an active enrolment for this academic year."),
  classFull: () => conflict("CLASS_FULL", "This class is full. Raise its capacity or choose another class."),
  classArchived: () => conflict("CLASS_ARCHIVED", "This class is archived and cannot take new learners."),
  learnerNotActive: () =>
    conflict("LEARNER_NOT_ACTIVE", "Only current learners can be enrolled. Re-admit the learner first."),
  enrolmentClosed: () => conflict("ENROLMENT_CLOSED", "This enrolment has already ended."),
  sameClass: () => conflict("SAME_CLASS", "The learner is already in this class."),
  differentYear: () =>
    unprocessable("DIFFERENT_YEAR", "A learner can only move to a class of the same academic year."),
  statusUnchanged: () => conflict("STATUS_UNCHANGED", "The learner already has this status."),
  invalidDate: () => unprocessable("INVALID_DATE", "The date must not be before the admission or enrolment date."),
  importRowsBlocked: () =>
    conflict("IMPORT_ROWS_BLOCKED", "Some of these learners can no longer be added. Check the list again."),
  yearNotFinished: (date: string) =>
    conflict("YEAR_NOT_FINISHED", "Learners can move once the last day of the year has passed.", { date }),
  notInClass: () =>
    conflict("LEARNERS_NOT_IN_CLASS", "Some of these learners already left the class. Reload the list and try again."),
  yearOrder: () => unprocessable("YEAR_ORDER", "Learners can only move to a later academic year."),
  houseInUse: () => conflict("HOUSE_IN_USE", "Learners still belong to this house. Deactivate it instead."),
  classInUse: () => conflict("CLASS_IN_USE", "Learners are enrolled in this class. Archive it instead."),
};

const uniqueConstraintErrors: Record<string, () => Error> = {
  // The answer to an admission got lost, and the same learner was then sent as a new one.
  learners_pkey: () => conflict("LEARNER_ALREADY_ADDED", "This learner is already at the school. Open them to change something."),
  student_learners_admission_number_unique: studentErrors.admissionNumberTaken,
  student_learner_guardians_unique: studentErrors.guardianAlreadyLinked,
  student_enrolments_one_active: studentErrors.alreadyEnrolled,
  student_houses_institution_code_unique: academicErrors.codeTaken,
};

/** Maps a unique violation of a learner table to its API error; anything else is re-thrown unchanged. */
export function rethrowStudentUnique(error: unknown): never {
  if (isUniqueViolation(error)) {
    const constraint = violatedConstraint(error);
    const toHttpError = constraint
      ? uniqueConstraintErrors[constraint]
      : undefined;
    if (toHttpError) throw toHttpError();
  }
  throw error;
}

export const changeErrors = {
  idUsed: () => conflict("CHANGE_ID_USED", "This change has the ID of another one. Make the change again."),
  madeBySomeoneElse: () => conflict("CHANGE_OF_SOMEONE_ELSE", "Someone else made this change. They have to sign in to send it."),
};

export const attendanceErrors = {
  notClassTeacher: () =>
    forbidden("NOT_CLASS_TEACHER", "You can only take registers for the classes you are assigned to."),
  futureDate: () => unprocessable("REGISTER_DATE_IN_FUTURE", "Registers cannot be taken for a day that has not come yet."),
  windowPassed: () =>
    forbidden(
      "REGISTER_WINDOW_PASSED",
      "This register is too old for you to change. Ask someone who manages attendance to correct it.",
    ),
  notSchoolDay: () => unprocessable("NOT_A_SCHOOL_DAY", "This day is not a school day for this school."),
  onHoliday: () => unprocessable("REGISTER_ON_HOLIDAY", "This day is a school holiday."),
  betweenTerms: () => unprocessable("REGISTER_BETWEEN_TERMS", "This day falls between two terms."),
  dateOutsideYear: () => unprocessable("DATE_OUTSIDE_YEAR", "The date is outside the class's academic year."),
  classArchived: () => conflict("CLASS_ARCHIVED", "This class is archived; its registers can no longer be changed."),
  invalidSession: () =>
    unprocessable("INVALID_SESSION", "This school does not take that register. Check the register settings."),
  registerChanged: () =>
    conflict("REGISTER_CHANGED", "Someone else saved this register while you were working. Reload it and try again."),
  registerIncomplete: (missing: number) =>
    unprocessable(
      "REGISTER_INCOMPLETE",
      `Mark every learner before submitting. ${missing} still ${missing === 1
        ? "has"
        : "have"} no mark.`,
    ),
  learnerNotInClass: () =>
    unprocessable("LEARNER_NOT_IN_CLASS", "A learner in this register is not in the class on that day."),
  correctionReasonRequired: () =>
    unprocessable("CORRECTION_REASON_REQUIRED", "Give a reason for changing marks on a submitted register."),
};

export const absenceErrors = {
  notFound: () => notFound("ABSENCE_NOT_FOUND", "The absence request was not found."),
  overlaps: () => conflict("ABSENCE_OVERLAPS", "There is already a request for some of these days."),
  decided: () => conflict("ABSENCE_DECIDED", "This request was already answered or withdrawn."),
  tooOld: () => unprocessable("ABSENCE_TOO_OLD", "This day is too long ago. Contact the school instead."),
};

export const announcementErrors = {
  notFound: () => notFound("ANNOUNCEMENT_NOT_FOUND", "The announcement was not found."),
  alreadyEmailed: () => conflict("ANNOUNCEMENT_EMAILED", "This announcement was already emailed."),
  emailNotStarted: () => conflict("ANNOUNCEMENT_EMAIL_NOT_STARTED", "The emails could not be started. Try again."),
  staffOnly: () => unprocessable("ANNOUNCEMENT_STAFF_ONLY", "Announcements for staff are not emailed."),
};

export const assessmentErrors = {
  notClassTeacher: () =>
    forbidden("NOT_CLASS_TEACHER", "You can only work with the assessments of the classes and subjects you teach."),
  assessmentNotFound: () => notFound("ASSESSMENT_NOT_FOUND", "The assessment was not found."),
  schemeNotFound: () => notFound("SCHEME_NOT_FOUND", "The grading scheme was not found."),
  componentNotFound: () => notFound("COMPONENT_NOT_FOUND", "The assessment component was not found."),
  componentNotForClass: () =>
    unprocessable("COMPONENT_NOT_FOR_CLASS", "This component is not part of the assessment structure for this class."),
  componentInUse: () =>
    conflict("COMPONENT_IN_USE", "Assessments are filed under a component you removed. Move or delete them first."),
  noComponents: () =>
    unprocessable("NO_COMPONENTS", "Set up the assessment components and weights in Settings before creating assessments."),
  invalidBands: (codes: string[]) =>
    unprocessable("INVALID_BANDS", `The grade bands are not valid (${[
      ...new Set(codes),
    ].join(", ")}). They must cover 0–100 without gaps or overlaps.`),
  schemeRetired: () => conflict("SCHEME_RETIRED", "This grading scheme was replaced by a newer version."),
  schemeInUse: () =>
    conflict("SCHEME_IN_USE", "Results were published with this grading scheme, so it cannot be deleted."),
  periodNotInClassYear: () =>
    unprocessable("PERIOD_NOT_IN_CLASS_YEAR", "The term is not part of the class's academic year."),
  dateOutsidePeriod: () => unprocessable("DATE_OUTSIDE_PERIOD", "The assessment date is outside the term."),
  courseNotFound: () => notFound("COURSE_NOT_FOUND", "The subject was not found."),
  maxBelowScores: () =>
    unprocessable("MAX_BELOW_SCORES", "Some learners already scored more than this maximum. Raise it or correct those marks first."),
  assessmentHasMarks: () =>
    conflict("ASSESSMENT_HAS_MARKS", "Marks have been entered for this assessment. Clear them before deleting it."),
  sheetChanged: () =>
    conflict("MARKS_CHANGED", "Someone else saved these marks while you were working. Reload and try again."),
  resultsPublished: () =>
    conflict("RESULTS_PUBLISHED", "The term results of this class are published. Reopen them before changing marks."),
  sheetIncomplete: (missing: number) =>
    unprocessable(
      "MARKS_INCOMPLETE",
      `Enter a score or flag for every learner before publishing. ${missing} still ${missing === 1
        ? "has"
        : "have"} none.`,
    ),
  invalidMark: () =>
    unprocessable("INVALID_MARK", "A score is above the assessment's maximum, or a learner has both a score and a flag."),
  learnerNotInClass: () =>
    unprocessable("LEARNER_NOT_IN_CLASS", "A learner on this sheet is not in the class for this assessment."),
  correctionReasonRequired: () =>
    unprocessable("CORRECTION_REASON_REQUIRED", "Give a reason for changing marks of a published assessment."),
  markRemovalNotAllowed: () =>
    unprocessable("MARK_REMOVAL_NOT_ALLOWED", "Marks of a published assessment can be changed but not removed."),
  noMarks: (className: string) =>
    conflict("RESULTS_WITHOUT_MARKS", "This class has no marks for this term yet.", { name: className }),
  publishForbidden: () =>
    forbidden("PUBLISH_FORBIDDEN", "Only people who manage assessment can publish or reopen results."),
  headRemarkForbidden: () =>
    forbidden("HEAD_REMARK_FORBIDDEN", "Only people who manage assessment can write the head teacher's remark."),
  classArchived: () => conflict("CLASS_ARCHIVED", "This class is archived; its assessments can no longer be changed."),
  learnerNotInPeriod: () =>
    unprocessable("LEARNER_NOT_IN_TERM", "The learner was not in a class during this term."),
};

export const billingErrors = {
  feesNotFound: () => notFound("FEES_NOT_FOUND", "These fees were not found."),
  feesInvoiced: () => conflict("FEES_INVOICED", "Invoices were already issued from these fees, so they can no longer be changed."),
  feesNameTaken: () => conflict("FEES_NAME_TAKEN", "Fees with this name already exist in this year."),
  invoiceNotFound: () => notFound("INVOICE_NOT_FOUND", "The invoice was not found."),
  invoiceCancelled: () => conflict("INVOICE_CANCELLED", "This invoice was cancelled."),
  audienceTooLarge: () =>
    unprocessable("AUDIENCE_TOO_LARGE", "That is too many learners at once. Choose some levels or classes instead."),
  dueDatePast: () => unprocessable("DUE_DATE_PAST", "The due date cannot be in the past."),
  numberUsed: (number: string) => conflict("NUMBER_USED", `The number ${number} was already used.`, { number }),
  numbersUsed: () => conflict("NUMBERS_USED", "The next numbers were all used already. Choose a higher next number."),
  discountTooLarge: () => unprocessable("DISCOUNT_TOO_LARGE", "The discount is more than the invoice total."),
  paymentNotFound: () => notFound("PAYMENT_NOT_FOUND", "The payment was not found."),
  paymentReversed: () => conflict("PAYMENT_REVERSED", "This payment was already reversed."),
  paymentInFuture: () => unprocessable("PAYMENT_IN_FUTURE", "The payment date cannot be in the future."),
  paymentRepeated: () => conflict("PAYMENT_REPEATED", "This payment form was already used. Close it and start again."),
};

export const admissionsErrors = {
  intakeNotFound: () => notFound("INTAKE_NOT_FOUND", "The intake was not found."),
  intakeNameTaken: () => conflict("INTAKE_NAME_TAKEN", "An intake with this name already exists."),
  intakeInUse: () => conflict("INTAKE_IN_USE", "This intake already has applications."),
  intakeClosed: () => conflict("INTAKE_CLOSED", "This intake is not taking applications."),
  levelHasApplications: () => conflict("LEVEL_HAS_APPLICATIONS", "A level with applications cannot be removed."),
  applicationNotFound: () => notFound("APPLICATION_NOT_FOUND", "The application was not found."),
  alreadyApplied: () => conflict("ALREADY_APPLIED", "This child already has an application for this intake."),
  statusChange: () => conflict("INVALID_STATUS_CHANGE", "The application cannot move to this status."),
  levelFull: () => conflict("LEVEL_FULL", "Every place at this level has been offered."),
  offerExpired: () => conflict("OFFER_EXPIRED", "This offer has expired."),
  offerDate: () => unprocessable("OFFER_DATE_PAST", "The offer must not end before today."),
  birthDate: () => unprocessable("BIRTH_DATE_INVALID", "The date of birth must be before the admission date."),
};

/** Maps the admissions unique indexes to their errors; anything else is re-thrown. */
export function rethrowAdmissionsUnique(error: unknown): never {
  if (isUniqueViolation(error)) {
    const constraint = violatedConstraint(error);
    if (constraint === "admissions_applications_child_unique") throw admissionsErrors.alreadyApplied();
    if (constraint === "admissions_intakes_name_unique") throw admissionsErrors.intakeNameTaken();
  }
  return rethrowStudentUnique(error);
}

export const scheduleErrors = {
  slotNotFound: () => unprocessable("SLOT_NOT_FOUND", "That lesson time does not exist. Reload the page and try again."),
  slotInUse: () =>
    conflict("SLOT_IN_USE", "Lessons are planned on a day or time you removed. Move or clear them first."),
  periodClosed: () => conflict("PERIOD_CLOSED", "This term is closed, so its timetable can no longer be changed."),
  teacherBusy: () => conflict("TEACHER_BUSY", "This teacher already has a lesson at this time."),
  roomBusy: () => conflict("ROOM_BUSY", "This room is already used at this time."),
  timetableEmpty: () => unprocessable("TIMETABLE_EMPTY", "Add lessons before publishing the timetable."),
  timetableNotEmpty: () => conflict("TIMETABLE_NOT_EMPTY", "This term already has lessons, so nothing was copied."),
  copyYear: () => unprocessable("COPY_YEAR", "A timetable can only be copied from another term of the same year."),
  activityNotFound: () => notFound("ACTIVITY_NOT_FOUND", "The activity was not found."),
};
