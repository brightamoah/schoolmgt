import type { GuardianDetails, GuardianLinkValues, Learner } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import type { LearnerValues } from "../queries/student/learners";
import { GUARDIAN_DETAILS } from "@athena/contracts";
import { findGuardian, insertGuardian, insertLink } from "../queries/student/guardians";
import { findHouse } from "../queries/student/houses";
import {
  admissionNumberExists,
  findLearnerDetail,
} from "../queries/student/learners";
import { takeNumbers } from "./billingNumbers";
import { studentErrors, unprocessable } from "./errors";
import { toLearner } from "./studentMappers";

type LearnerFieldsInput = {
  first_name: string;
  middle_name: string | null;
  last_name: string;
  preferred_name: string | null;
  date_of_birth: string | null;
  sex: LearnerValues["sex"];
  admission_date: string;
  nationality: string | null;
  national_id: string | null;
  religion: string | null;
  home_language: string | null;
  residency: LearnerValues["residency"];
  house_id: string | null;
  previous_school: string | null;
  exam_index_number: string | null;
  medical_notes: string | null;
  special_needs: string | null;
};
/** An edit leaves out the health notes it does not know, so they stay as they are. */
type LearnerEditInput = Omit<LearnerFieldsInput, "medical_notes" | "special_needs"> & {
  medical_notes?: string | null | undefined;
  special_needs?: string | null | undefined;
};

export function learnerValues(input: LearnerFieldsInput, admissionNumber: string): LearnerValues {
  return {
    admissionNumber,
    firstName: input.first_name,
    middleName: input.middle_name,
    lastName: input.last_name,
    preferredName: input.preferred_name,
    dateOfBirth: input.date_of_birth,
    sex: input.sex,
    admissionDate: input.admission_date,
    nationality: input.nationality,
    nationalId: input.national_id,
    religion: input.religion,
    homeLanguage: input.home_language,
    residency: input.residency,
    houseId: input.house_id,
    previousSchool: input.previous_school,
    examIndexNumber: input.exam_index_number,
    medicalNotes: input.medical_notes,
    specialNeeds: input.special_needs,
  };
}

export function learnerEdits(input: LearnerEditInput, admissionNumber: string): Partial<LearnerValues> {
  const { medicalNotes, specialNeeds, ...values } = learnerValues({
    ...input,
    medical_notes: input.medical_notes ?? null,
    special_needs: input.special_needs ?? null,
  }, admissionNumber);
  return {
    ...values,
    ...(input.medical_notes === undefined
      ? {}
      : { medicalNotes }),
    ...(input.special_needs === undefined
      ? {}
      : { specialNeeds }),
  };
}

/** A house must belong to the learner's institution. */
export async function assertHouse(db: DbClient, tenantId: string, institutionId: string, houseId: string | null) {
  if (!houseId) return;
  const house = await findHouse(db, tenantId, houseId);
  if (!house || house.institutionId !== institutionId) {
    throw unprocessable("INVALID_REFERENCE", "The selected house does not belong to this institution.");
  }
}

/**
 * The typed admission number when given (it must be free), otherwise the next generated one.
 * Generated numbers skip values a person already typed for another learner.
 */
export async function resolveAdmissionNumber(
  db: DbClient,
  tenantId: string,
  institution: { id: string; code: string },
  typed: string | null,
  admissionDate: string,
): Promise<string> {
  if (typed) {
    if (await admissionNumberExists(db, tenantId, institution.id, typed)) throw studentErrors.admissionNumberTaken();
    return typed;
  }

  const [candidate] = await takeNumbers(
    db,
    "admission",
    {
      tenant_id: tenantId,
      institution_id: institution.id,
      institution_code: institution.code,
      today: admissionDate,
    },
    1,
  );
  if (!candidate) throw studentErrors.admissionNumberUnavailable();
  return candidate;
}

/** Links an existing guardian or creates a new one, keeping a single primary contact. */
export async function linkGuardian(db: DbClient, tenantId: string, learnerId: string, link: GuardianLinkValues) {
  let guardianId: string;
  if (link.guardian_id) {
    const existing = await findGuardian(db, tenantId, link.guardian_id);
    if (!existing) throw studentErrors.guardianNotFound();
    guardianId = existing.id;
  }
  else if (link.guardian) {
    guardianId = (await insertGuardian(db, tenantId, link.guardian)).id;
  }
  else {
    throw studentErrors.guardianNotFound();
  }

  await insertLink(db, {
    tenantId,
    learnerId,
    guardianId,
    relationship: link.relationship,
    isPrimary: link.is_primary,
    isEmergencyContact: link.is_emergency_contact,
    isFeePayer: link.is_fee_payer,
    canPickUp: link.can_pick_up,
    livesWith: link.lives_with,
  });
  return guardianId;
}

export function sameGuardian(before: GuardianDetails, now: GuardianDetails): boolean {
  return GUARDIAN_DETAILS.every(field => before[field] === now[field]);
}

/** Reads a learner for the response, or throws LEARNER_NOT_FOUND. */
export async function loadLearner(db: DbClient, tenantId: string, id: string, includeHealth: boolean): Promise<Learner> {
  const row = await findLearnerDetail(db, tenantId, id);
  if (!row) throw studentErrors.learnerNotFound();
  return toLearner(row, includeHealth);
}
