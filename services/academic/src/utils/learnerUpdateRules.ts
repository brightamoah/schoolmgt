import type { ImportLearnersValues, LearnerImportChange } from "@athena/contracts";
import type { LearnerForUpdate } from "../queries/student/learners";

/** Pure rules for a spreadsheet row about a learner who is already in the school. */

type ImportRow = ImportLearnersValues["rows"][number];
type ImportGuardian = NonNullable<ImportRow["learner"]["guardians"][number]["guardian"]>;
type LearnerColumns = Pick<
  LearnerForUpdate,
  | "firstName"
  | "middleName"
  | "lastName"
  | "preferredName"
  | "dateOfBirth"
  | "sex"
  | "admissionDate"
  | "nationality"
  | "nationalId"
  | "religion"
  | "homeLanguage"
  | "residency"
  | "houseId"
  | "previousSchool"
  | "examIndexNumber"
  | "medicalNotes"
>;
type StoredGuardian = LearnerForUpdate["guardianLinks"][number]["guardian"];
export type GuardianDetails = Pick<
  StoredGuardian,
  "title" | "firstName" | "lastName" | "phone" | "altPhone" | "email" | "occupation" | "address"
>;

export function sameText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

type Person = { firstName: string; lastName: string; dateOfBirth: string | null };

/** Letters to add, remove or replace to get from one word to the other. */
function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(
        previous[j]! + 1,
        current[j - 1]! + 1,
        previous[j - 1]! + (a[i - 1] === b[j - 1]
          ? 0
          : 1),
      );
    }
    previous = current;
  }
  return previous[b.length]!;
}

/** `Yao` for `Yaw`: a corrected spelling, not another name. */
function isSpelling(a: string, b: string): boolean {
  return editDistance(a, b) <= (Math.min(a.length, b.length) > 5
    ? 2
    : 1);
}

/**
 * Whether a row with a used admission number is about the person who has it. A corrected birth date,
 * surname or spelling is fine; anyone else must not be overwritten. Twins share a surname and a birth
 * date, so then the first names must be nearly the same.
 */
export function isSamePerson(row: Person, learner: Person): boolean {
  const [first, storedFirst] = [
    sameText(row.firstName),
    sameText(learner.firstName),
  ];
  const sameSurname = sameText(row.lastName) === sameText(learner.lastName);
  if (first === storedFirst && sameSurname) return true;
  if (row.dateOfBirth === null || row.dateOfBirth !== learner.dateOfBirth) return false;
  return first === storedFirst || (sameSurname && isSpelling(first, storedFirst));
}

/** The values that are filled in and different. An empty cell never clears what is stored. */
function differences<T extends object>(filled: T, stored: T): Partial<T> {
  return Object.fromEntries(Object.entries(filled).filter(([key, value]) =>
    value !== null && value !== stored[key as keyof T])) as Partial<T>;
}

const changeNames: Record<keyof LearnerColumns, LearnerImportChange> = {
  firstName: "first_name",
  middleName: "middle_name",
  lastName: "last_name",
  preferredName: "preferred_name",
  dateOfBirth: "date_of_birth",
  sex: "sex",
  admissionDate: "admission_date",
  nationality: "nationality",
  nationalId: "national_id",
  religion: "religion",
  homeLanguage: "home_language",
  residency: "residency",
  houseId: "house",
  previousSchool: "previous_school",
  examIndexNumber: "exam_index_number",
  medicalNotes: "medical_notes",
};

export type GuardianPlan = {
  /** The stored guardian this is about; null for someone new to this learner. */
  guardianId: string | null;
  details: Partial<GuardianDetails>;
  relationship: LearnerForUpdate["guardianLinks"][number]["relationship"] | null;
  /** Position in the row. */
  index: number;
};

export type LearnerUpdatePlan = {
  values: Partial<LearnerColumns>;
  guardians: GuardianPlan[];
  /** The class to end up in, when it is another one. */
  classGroupId: string | null;
  changes: LearnerImportChange[];
};

function guardianDetails(guardian: ImportGuardian, stored: GuardianDetails): Partial<GuardianDetails> {
  const details = differences<GuardianDetails>({
    title: guardian.title,
    firstName: guardian.first_name,
    lastName: guardian.last_name,
    phone: guardian.phone,
    altPhone: guardian.alt_phone,
    email: guardian.email,
    occupation: guardian.occupation,
    address: guardian.address,
  }, stored);
  // Families share guardians: capitals alone would change back and forth between their rows.
  for (const key of ["firstName", "lastName"] as const) {
    if (details[key] && sameText(details[key]) === sameText(stored[key])) delete details[key];
  }
  return details;
}

/**
 * Finds the stored guardian by name, else by phone number and relationship (a corrected name).
 * Anyone else in the row is added; nobody is removed.
 */
function planGuardians({ learner, defaulted }: ImportRow, stored: LearnerForUpdate): GuardianPlan[] {
  const waiting = [...stored.guardianLinks];
  const seen = new Set<string>();
  const plans = learner.guardians.flatMap((link, index): GuardianPlan[] => {
    const person = link.guardian!;
    // The same person written twice in one row is one guardian.
    const key = JSON.stringify([
      sameText(person.first_name),
      sameText(person.last_name),
      person.phone,
    ]);
    if (seen.has(key)) return [];
    seen.add(key);
    const relationship = defaulted.includes(index === 0
      ? "first_relationship"
      : "second_relationship")
      ? null
      : link.relationship;
    const named = waiting.filter(({ guardian }) =>
      sameText(guardian.firstName) === sameText(person.first_name)
      && sameText(guardian.lastName) === sameText(person.last_name));
    const found = named.find(({ guardian }) => guardian.phone === person.phone)
      ?? named[0]
      ?? waiting.find(item => item.guardian.phone === person.phone && item.relationship === relationship);
    if (!found) {
      return [
        {
          guardianId: null,
          details: {},
          relationship: link.relationship,
          index,
        },
      ];
    }

    waiting.splice(waiting.indexOf(found), 1);
    return [
      {
        guardianId: found.guardian.id,
        details: guardianDetails(person, found.guardian),
        relationship: relationship === found.relationship
          ? null
          : relationship,
        index,
      },
    ];
  });
  return plans.filter(plan => plan.guardianId === null || plan.relationship !== null || Object.keys(plan.details).length > 0);
}

/** What a row changes about a learner; `yearId` is the year of the row's class. */
export function planLearnerUpdate(row: ImportRow, stored: LearnerForUpdate, yearId: string | null): LearnerUpdatePlan {
  const { learner, defaulted } = row;
  const values = differences<LearnerColumns>({
    firstName: learner.first_name,
    middleName: learner.middle_name,
    lastName: learner.last_name,
    preferredName: learner.preferred_name,
    dateOfBirth: learner.date_of_birth,
    sex: learner.sex,
    admissionDate: learner.admission_date,
    nationality: learner.nationality,
    nationalId: learner.national_id,
    religion: learner.religion,
    homeLanguage: learner.home_language,
    residency: learner.residency,
    houseId: learner.house_id,
    previousSchool: learner.previous_school,
    examIndexNumber: learner.exam_index_number,
    medicalNotes: learner.medical_notes,
  }, stored);
  if (defaulted.includes("admission_date")) delete values.admissionDate;
  if (defaulted.includes("residency")) delete values.residency;
  // Nobody joins after the day they left.
  if (stored.leftOn && values.admissionDate && values.admissionDate > stored.leftOn) delete values.admissionDate;

  const guardians = planGuardians(row, stored);
  const target = learner.enrolment?.class_group_id ?? null;
  const classGroupId = target && yearId && changesClass(stored, target, yearId)
    ? target
    : null;

  return {
    values,
    guardians,
    classGroupId,
    changes: [
      ...Object.keys(values).map(key => changeNames[key as keyof LearnerColumns]),
      ...(classGroupId
        ? ["class" as const]
        : []),
      ...(guardians.length > 0
        ? ["guardians" as const]
        : []),
    ],
  };
}

/** Someone who left the school keeps the class they had. */
export function changesClass(
  stored: Pick<LearnerForUpdate, "status"> & {
    enrolments: { academicYearId: string; classGroupId: string; status: string }[];
  },
  classGroupId: string,
  yearId: string,
): boolean {
  if (stored.status !== "active" && stored.status !== "suspended") return false;
  return !stored.enrolments.some(item =>
    item.status === "active" && item.academicYearId === yearId && item.classGroupId === classGroupId);
}
