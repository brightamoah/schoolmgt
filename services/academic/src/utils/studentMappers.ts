import type {
  ClassRoster,
  CurrentEnrolment,
  Enrolment,
  Guardian,
  GuardianMatch,
  House,
  Learner,
  LearnerExportItem,
  LearnerGuardian,
  LearnerListItem,
  RosterEntry,
} from "@athena/contracts";
import type {
  ClassGroup as ClassGroupRow,
  Enrolment as EnrolmentRow,
  Guardian as GuardianRow,
  House as HouseRow,
  LearnerGuardian as LearnerGuardianRow,
  Learner as LearnerRow,
} from "@athena/database";
import { photoVersion } from "./photos";

export function toHouse(row: HouseRow & { learnerCount: number }): House {
  return {
    id: row.id,
    institution_id: row.institutionId,
    code: row.code,
    name: row.name,
    is_active: row.isActive,
    learner_count: Number(row.learnerCount),
  };
}

export function toGuardian(row: GuardianRow): Guardian {
  return {
    id: row.id,
    title: row.title,
    first_name: row.firstName,
    last_name: row.lastName,
    phone: row.phone,
    alt_phone: row.altPhone,
    email: row.email,
    occupation: row.occupation,
    address: row.address,
    preferred_language: row.preferredLanguage,
    has_portal_access: row.userId !== null,
  };
}

export type LinkRow = LearnerGuardianRow & { guardian: GuardianRow };

export function toLearnerGuardian(row: LinkRow): LearnerGuardian {
  return {
    guardian: toGuardian(row.guardian),
    relationship: row.relationship,
    is_primary: row.isPrimary,
    is_emergency_contact: row.isEmergencyContact,
    is_fee_payer: row.isFeePayer,
    can_pick_up: row.canPickUp,
    lives_with: row.livesWith,
  };
}

/** Primary contact first, then the order the guardians were added. */
export function toLearnerGuardians(rows: LinkRow[]): LearnerGuardian[] {
  return [...rows]
    .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.createdAt.getTime() - b.createdAt.getTime())
    .map(toLearnerGuardian);
}

export type GuardianMatchRow = GuardianRow & {
  learnerLinks: { learner: Pick<LearnerRow, "id" | "firstName" | "lastName" | "admissionNumber"> }[];
};

export function toGuardianMatch(row: GuardianMatchRow): GuardianMatch {
  return {
    ...toGuardian(row),
    learners: row.learnerLinks.map(link => ({
      id: link.learner.id,
      name: `${link.learner.firstName} ${link.learner.lastName}`,
      admission_number: link.learner.admissionNumber,
    })),
  };
}

export type EnrolmentRowWithNames = EnrolmentRow & {
  academicYear: { name: string; status: string };
  classGroup: { name: string };
  level: { name: string } | null;
  programme: { name: string } | null;
};

export function toEnrolment(row: EnrolmentRowWithNames): Enrolment {
  return {
    id: row.id,
    learner_id: row.learnerId,
    academic_year_id: row.academicYearId,
    academic_year_name: row.academicYear.name,
    class_group_id: row.classGroupId,
    class_name: row.classGroup.name,
    education_level_id: row.educationLevelId,
    level_name: row.level?.name ?? null,
    programme_id: row.programmeId,
    programme_name: row.programme?.name ?? null,
    status: row.status,
    enrolled_on: row.enrolledOn,
    left_on: row.leftOn,
    reason: row.reason,
  };
}

type ActiveEnrolmentRow = Pick<EnrolmentRow, "id" | "academicYearId" | "classGroupId" | "educationLevelId" | "enrolledOn"> & {
  academicYear: { status: string };
  classGroup: { name: string };
  level: { name: string } | null;
};

/**
 * The enrolment to show as "current": the one in `preferYearId` when filtering by year, else the
 * one in the active academic year, else the most recent.
 */
export function pickCurrentEnrolment(
  rows: ActiveEnrolmentRow[],
  preferYearId?: string,
): CurrentEnrolment | null {
  const ranked = [...rows].sort((a, b) => {
    const rank = (row: ActiveEnrolmentRow) =>
      row.academicYearId === preferYearId
        ? 0
        : row.academicYear.status === "active"
          ? 1
          : 2;
    return rank(a) - rank(b) || b.enrolledOn.localeCompare(a.enrolledOn);
  });
  const row = ranked[0];
  if (!row) return null;
  return {
    id: row.id,
    academic_year_id: row.academicYearId,
    class_group_id: row.classGroupId,
    class_name: row.classGroup.name,
    education_level_id: row.educationLevelId,
    level_name: row.level?.name ?? null,
  };
}

type LearnerCoreRow = Pick<
  LearnerRow,
  | "id"
  | "institutionId"
  | "admissionNumber"
  | "firstName"
  | "middleName"
  | "lastName"
  | "preferredName"
  | "dateOfBirth"
  | "sex"
  | "status"
  | "residency"
  | "houseId"
  | "photoRef"
>;

function learnerCore(row: LearnerCoreRow) {
  return {
    id: row.id,
    institution_id: row.institutionId,
    admission_number: row.admissionNumber,
    first_name: row.firstName,
    middle_name: row.middleName,
    last_name: row.lastName,
    preferred_name: row.preferredName,
    date_of_birth: row.dateOfBirth,
    sex: row.sex,
    status: row.status,
    residency: row.residency,
    house_id: row.houseId,
    photo_version: photoVersion(row.photoRef),
  };
}

export type LearnerListRowLike = LearnerCoreRow & {
  enrolments: ActiveEnrolmentRow[];
  guardianLinks: (Pick<LearnerGuardianRow, "relationship"> & {
    guardian: Pick<GuardianRow, "title" | "firstName" | "lastName" | "phone">;
  })[];
};

export function toLearnerListItem(row: LearnerListRowLike, preferYearId?: string): LearnerListItem {
  const primary = row.guardianLinks[0];
  return {
    ...learnerCore(row),
    current_enrolment: pickCurrentEnrolment(row.enrolments, preferYearId),
    primary_guardian: primary
      ? {
          name: [primary.guardian.title, primary.guardian.firstName, primary.guardian.lastName].filter(Boolean).join(" "),
          phone: primary.guardian.phone,
          relationship: primary.relationship,
        }
      : null,
  };
}

export type LearnerExportRow = Pick<
  LearnerRow,
  | "admissionNumber"
  | "firstName"
  | "middleName"
  | "lastName"
  | "preferredName"
  | "dateOfBirth"
  | "sex"
  | "status"
  | "admissionDate"
  | "residency"
  | "nationality"
  | "nationalId"
  | "religion"
  | "homeLanguage"
  | "previousSchool"
  | "examIndexNumber"
> & {
  house: { name: string } | null;
  enrolments: { academicYearId: string; academicYear: { status: string }; classGroup: { name: string } }[];
  guardianLinks: (Pick<LearnerGuardianRow, "relationship"> & {
    guardian: Pick<
      GuardianRow,
      "title" | "firstName" | "lastName" | "phone" | "altPhone" | "email" | "occupation" | "address"
    >;
  })[];
};

export function toLearnerExportItem(row: LearnerExportRow, preferYearId?: string): LearnerExportItem {
  const enrolment = row.enrolments.find(item => item.academicYearId === preferYearId)
    ?? row.enrolments.find(item => item.academicYear.status === "active")
    ?? row.enrolments[0];
  return {
    admission_number: row.admissionNumber,
    first_name: row.firstName,
    middle_name: row.middleName,
    last_name: row.lastName,
    preferred_name: row.preferredName,
    date_of_birth: row.dateOfBirth,
    sex: row.sex,
    status: row.status,
    admission_date: row.admissionDate,
    class_name: enrolment?.classGroup.name ?? null,
    residency: row.residency,
    house_name: row.house?.name ?? null,
    nationality: row.nationality,
    national_id: row.nationalId,
    religion: row.religion,
    home_language: row.homeLanguage,
    previous_school: row.previousSchool,
    exam_index_number: row.examIndexNumber,
    guardians: row.guardianLinks.map(({ relationship, guardian }) => ({
      relationship,
      title: guardian.title,
      first_name: guardian.firstName,
      last_name: guardian.lastName,
      phone: guardian.phone,
      alt_phone: guardian.altPhone,
      email: guardian.email,
      occupation: guardian.occupation,
      address: guardian.address,
    })),
  };
}

export type LearnerDetailLike = LearnerRow & {
  guardianLinks: LinkRow[];
  enrolments: EnrolmentRowWithNames[];
};

/** Health notes are included only when `includeHealth` (the caller may manage learners). */
export function toLearner(row: LearnerDetailLike, includeHealth: boolean): Learner {
  const active = row.enrolments.filter(enrolment => enrolment.status === "active");
  return {
    ...learnerCore(row),
    current_enrolment: pickCurrentEnrolment(active),
    status_reason: row.statusReason,
    admission_date: row.admissionDate,
    left_on: row.leftOn,
    nationality: row.nationality,
    national_id: row.nationalId,
    religion: row.religion,
    home_language: row.homeLanguage,
    previous_school: row.previousSchool,
    exam_index_number: row.examIndexNumber,
    has_portal_access: row.userId !== null,
    ...(includeHealth
      ? {
          health: { medical_notes: row.medicalNotes, special_needs: row.specialNeeds },
        }
      : {}),
    version: row.version,
    created_at: row.createdAt.toISOString(),
    guardians: toLearnerGuardians(row.guardianLinks),
    enrolments: row.enrolments.map(toEnrolment),
  };
}

export type RosterRow = Pick<EnrolmentRow, "id" | "enrolledOn"> & {
  learner: Pick<
    LearnerRow,
    "id" | "admissionNumber" | "firstName" | "middleName" | "lastName" | "preferredName" | "sex" | "status" | "photoRef"
  >;
};

export function toRosterEntry(row: RosterRow): RosterEntry {
  return {
    enrolment_id: row.id,
    learner_id: row.learner.id,
    admission_number: row.learner.admissionNumber,
    first_name: row.learner.firstName,
    middle_name: row.learner.middleName,
    last_name: row.learner.lastName,
    preferred_name: row.learner.preferredName,
    sex: row.learner.sex,
    status: row.learner.status,
    photo_version: photoVersion(row.learner.photoRef),
    enrolled_on: row.enrolledOn,
  };
}

export function toClassRoster(
  classGroup: Pick<ClassGroupRow, "id" | "academicYearId" | "capacity">,
  yearClosed: boolean,
  rows: RosterRow[],
): ClassRoster {
  return {
    class_group_id: classGroup.id,
    academic_year_id: classGroup.academicYearId,
    capacity: classGroup.capacity,
    year_closed: yearClosed,
    learners: rows.map(toRosterEntry),
  };
}
