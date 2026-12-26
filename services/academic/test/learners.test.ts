import type { EnrolmentCheck } from "../src/utils/enrolmentRules";
import { learnerListItemSchema, learnerSchema, normalisePhoneNumber } from "@athena/contracts";
import { describe, expect, it } from "vitest";
import { escapeLike, searchTokens } from "../src/queries/student/learners";
import { admissionYear, formatAdmissionNumber } from "../src/utils/admissionNumbers";
import { enrolmentProblem, isClassFull, planStatusChange, today } from "../src/utils/enrolmentRules";
import { rethrowStudentUnique, violatedConstraint } from "../src/utils/errors";
import {
  pickCurrentEnrolment,
  toLearner,
  toLearnerGuardians,
  toLearnerListItem,
} from "../src/utils/studentMappers";

const tenantId = "0193d1a0-0000-7000-8000-000000000001";
const institutionId = "0193d1a0-0000-7000-8000-000000000002";
const yearId = "0193d1a0-0000-7000-8000-000000000003";
const otherYearId = "0193d1a0-0000-7000-8000-000000000004";
const classId = "0193d1a0-0000-7000-8000-000000000005";
const learnerId = "0193d1a0-0000-7000-8000-000000000006";
const guardianId = "0193d1a0-0000-7000-8000-000000000007";
const secondGuardianId = "0193d1a0-0000-7000-8000-000000000008";
const enrolmentId = "0193d1a0-0000-7000-8000-000000000009";
const now = new Date("2026-09-01T08:00:00Z");

describe("admission numbers", () => {
  it("formats <school code>/<year>/<4-digit sequence>", () => {
    expect(formatAdmissionNumber("AKM-PRI", 2026, 1)).toBe("AKM-PRI/2026/0001");
    expect(formatAdmissionNumber(" akm ", 2026, 42)).toBe("AKM/2026/0042");
  });

  it("keeps growing past 9999", () => {
    expect(formatAdmissionNumber("AKM", 2026, 12345)).toBe("AKM/2026/12345");
  });

  it("rejects a non-positive sequence", () => {
    expect(() => formatAdmissionNumber("AKM", 2026, 0)).toThrow(RangeError);
    expect(() => formatAdmissionNumber("AKM", 2026, 1.5)).toThrow(RangeError);
  });

  it("takes the year from the admission date", () => {
    expect(admissionYear("2027-01-08")).toBe(2027);
  });
});

describe("phone normalisation", () => {
  it("reads Ghanaian local numbers", () => {
    expect(normalisePhoneNumber("024 123 4567")).toBe("+233241234567");
    expect(normalisePhoneNumber("0244-123-456")).toBe("+233244123456");
    expect(normalisePhoneNumber("(020) 123 4567")).toBe("+233201234567");
  });

  it("reads international forms", () => {
    expect(normalisePhoneNumber("+233 24 123 4567")).toBe("+233241234567");
    expect(normalisePhoneNumber("00233241234567")).toBe("+233241234567");
    expect(normalisePhoneNumber("233241234567")).toBe("+233241234567");
    expect(normalisePhoneNumber("241234567")).toBe("+233241234567");
  });

  it("uses the school's country for local numbers", () => {
    expect(normalisePhoneNumber("0803 123 4567", "NG")).toBe("+2348031234567");
    expect(normalisePhoneNumber("07700 900123", "GB")).toBe("+447700900123");
    expect(normalisePhoneNumber("+44 7700 900123", "GH")).toBe("+447700900123");
  });

  it("rejects numbers that cannot be right", () => {
    expect(normalisePhoneNumber("")).toBeNull();
    expect(normalisePhoneNumber("024 123")).toBeNull();
    expect(normalisePhoneNumber("0241234567890")).toBeNull();
    expect(normalisePhoneNumber("call me")).toBeNull();
    expect(normalisePhoneNumber("+0241234567")).toBeNull();
  });
});

describe("search helpers", () => {
  it("escapes LIKE wildcards", () => {
    expect(escapeLike("50%_off\\")).toBe("50\\%\\_off\\\\");
  });

  it("splits search words and caps them", () => {
    expect(searchTokens("  Kofi   Mensah ")).toEqual(["Kofi", "Mensah"]);
    expect(searchTokens(undefined)).toEqual([]);
    expect(searchTokens("a b c d e f g")).toHaveLength(5);
  });
});

describe("enrolment rules", () => {
  function check(overrides: Partial<EnrolmentCheck> = {}): EnrolmentCheck {
    return {
      institutionId,
      classGroup: { institutionId, status: "active", capacity: 30 },
      year: { institutionId, status: "active" },
      learners: [
        { institutionId, status: "active", enrolledInYear: false },
      ],
      activeInClass: 10,
      overrideCapacity: false,
      ...overrides,
    };
  }

  it("accepts a current learner into an open class with room", () => {
    expect(enrolmentProblem(check())).toBeNull();
    expect(enrolmentProblem(check({
      year: { institutionId, status: "planned" },
    }))).toBeNull();
    expect(enrolmentProblem(check({
      classGroup: { institutionId, status: "active", capacity: null },
    }))).toBeNull();
  });

  it("rejects classes and years of another institution", () => {
    expect(enrolmentProblem(check({ classGroup: null }))).toBe("INVALID_REFERENCE");
    expect(enrolmentProblem(check({
      classGroup: { institutionId: tenantId, status: "active", capacity: 30 },
    }))).toBe(
      "INVALID_REFERENCE",
    );
    expect(enrolmentProblem(check({
      year: { institutionId: tenantId, status: "active" },
    }))).toBe("INVALID_REFERENCE");
    expect(enrolmentProblem(check({
      learners: [
        { institutionId: tenantId, status: "active", enrolledInYear: false },
      ],
    })))
      .toBe("INVALID_REFERENCE");
  });

  it("rejects closed years and archived classes", () => {
    expect(enrolmentProblem(check({
      year: { institutionId, status: "closed" },
    }))).toBe("YEAR_CLOSED");
    expect(enrolmentProblem(check({
      classGroup: { institutionId, status: "archived", capacity: 30 },
    }))).toBe(
      "CLASS_ARCHIVED",
    );
  });

  it("allows one active enrolment per learner per year", () => {
    expect(enrolmentProblem(check({
      learners: [
        { institutionId, status: "active", enrolledInYear: true },
      ],
    }))).toBe(
      "ALREADY_ENROLLED",
    );
  });

  it("only enrols current learners", () => {
    expect(enrolmentProblem(check({
      learners: [
        { institutionId, status: "suspended", enrolledInYear: false },
      ],
    })))
      .toBeNull();
    for (const status of [
      "graduated",
      "transferred",
      "withdrawn",
      "deceased",
    ] as const) {
      expect(enrolmentProblem(check({
        learners: [
          { institutionId, status, enrolledInYear: false },
        ],
      }))).toBe(
        "LEARNER_NOT_ACTIVE",
      );
    }
  });

  it("refuses a full class unless capacity is overridden", () => {
    expect(enrolmentProblem(check({ activeInClass: 30 }))).toBe("CLASS_FULL");
    expect(enrolmentProblem(check({ activeInClass: 30, overrideCapacity: true }))).toBeNull();
    const three = Array.from({ length: 3 }, () => ({ institutionId, status: "active" as const, enrolledInYear: false }));
    expect(enrolmentProblem(check({ activeInClass: 28, learners: three }))).toBe("CLASS_FULL");
    expect(enrolmentProblem(check({ activeInClass: 27, learners: three }))).toBeNull();
  });

  it("counts capacity exactly", () => {
    expect(isClassFull(30, 29, 1)).toBe(false);
    expect(isClassFull(30, 30, 1)).toBe(true);
    expect(isClassFull(null, 500, 10)).toBe(false);
  });
});

describe("status changes", () => {
  const learner = { status: "active" as const, admissionDate: "2026-09-01" };

  it("closes the enrolment when a learner leaves", () => {
    expect(planStatusChange(learner, "graduated", "2027-07-30")).toEqual({
      leftOn: "2027-07-30",
      closeEnrolmentsAs: "completed",
    });
    expect(planStatusChange(learner, "transferred", "2027-01-10")).toEqual({
      leftOn: "2027-01-10",
      closeEnrolmentsAs: "transferred",
    });
    expect(planStatusChange(learner, "deceased", "2027-01-10")).toEqual({
      leftOn: "2027-01-10",
      closeEnrolmentsAs: "withdrawn",
    });
  });

  it("keeps enrolments on suspension and clears the leaving date on re-admission", () => {
    expect(planStatusChange(learner, "suspended", "2027-01-10")).toEqual({ leftOn: null, closeEnrolmentsAs: null });
    expect(planStatusChange({ ...learner, status: "withdrawn" }, "active", "2027-01-10")).toEqual({
      leftOn: null,
      closeEnrolmentsAs: null,
    });
  });

  it("rejects no-op changes and leaving before admission", () => {
    expect(planStatusChange(learner, "active", "2027-01-10")).toBe("STATUS_UNCHANGED");
    expect(planStatusChange(learner, "withdrawn", "2026-08-31")).toBe("INVALID_DATE");
  });

  it("formats today as an ISO date", () => {
    expect(today(new Date("2026-12-22T23:59:00Z"))).toBe("2026-12-22");
  });
});

describe("unique violations", () => {
  const wrapped = (constraint: string) => ({
    message: "query failed",
    cause: { code: "23505", constraint_name: constraint },
  });

  it("finds the constraint through the cause chain", () => {
    expect(violatedConstraint(wrapped("student_enrolments_one_active"))).toBe("student_enrolments_one_active");
    expect(violatedConstraint(new Error("x"))).toBeNull();
  });

  it("maps learner constraints to API errors", () => {
    expect(() => rethrowStudentUnique(wrapped("student_learners_admission_number_unique"))).toThrow(
      expect.objectContaining({ statusText: "ADMISSION_NUMBER_TAKEN" }),
    );
    expect(() => rethrowStudentUnique(wrapped("student_enrolments_one_active"))).toThrow(
      expect.objectContaining({ statusText: "ALREADY_ENROLLED" }),
    );
    expect(() => rethrowStudentUnique(wrapped("student_learner_guardians_unique"))).toThrow(
      expect.objectContaining({ statusText: "GUARDIAN_ALREADY_LINKED" }),
    );
    const other = new Error("boom");
    expect(() => rethrowStudentUnique(other)).toThrow(other);
  });
});

const learnerRow = {
  id: learnerId,
  tenantId,
  institutionId,
  admissionNumber: "AKM/2026/0001",
  firstName: "Ama",
  middleName: "Serwaa",
  lastName: "Mensah",
  preferredName: null,
  dateOfBirth: "2016-03-14",
  sex: "female" as const,
  status: "active" as const,
  statusReason: null,
  admissionDate: "2026-09-01",
  leftOn: null,
  nationality: "GH",
  nationalId: "GHA-123456789-0",
  religion: null,
  homeLanguage: "Twi",
  residency: "day" as const,
  houseId: null,
  previousSchool: null,
  examIndexNumber: null,
  medicalNotes: "Asthma: inhaler in bag",
  specialNeeds: null,
  photoRef: `r2://files/tenants/${tenantId}/learners/0b7e2c14-5d1f-4c8e-9a55-3f1f0a3b2c1d.webp`,
  userId: null,
  createdAt: now,
  updatedAt: now,
};

function guardianRow(id: string, firstName: string) {
  return {
    id,
    tenantId,
    title: "Mrs",
    firstName,
    lastName: "Mensah",
    phone: "+233241234567",
    altPhone: null,
    email: null,
    occupation: "Trader",
    address: "Kumasi",
    preferredLanguage: "Twi",
    userId: null,
    createdAt: now,
    updatedAt: now,
  };
}

function link(id: string, firstName: string, isPrimary: boolean, createdAt: Date) {
  return {
    id,
    tenantId,
    learnerId,
    guardianId: id,
    relationship: "mother" as const,
    isPrimary,
    isEmergencyContact: true,
    isFeePayer: true,
    canPickUp: true,
    livesWith: true,
    createdAt,
    updatedAt: createdAt,
    guardian: guardianRow(id, firstName),
  };
}

const enrolmentRow = {
  id: enrolmentId,
  tenantId,
  institutionId,
  learnerId,
  academicYearId: yearId,
  classGroupId: classId,
  educationLevelId: null,
  programmeId: null,
  status: "active" as const,
  enrolledOn: "2026-09-01",
  leftOn: null,
  reason: null,
  createdAt: now,
  updatedAt: now,
  academicYear: { name: "2026/27", status: "active" },
  classGroup: { name: "Basic 4 Gold" },
  level: { name: "Basic 4" },
  programme: null,
};

describe("learner mappers", () => {
  it("puts the primary guardian first, then by date added", () => {
    const later = new Date("2026-09-02T08:00:00Z");
    const result = toLearnerGuardians([
      link(guardianId, "Akosua", false, now),
      link(secondGuardianId, "Abena", true, later),
    ]);
    expect(result.map(item => item.guardian.first_name)).toEqual(["Abena", "Akosua"]);
    expect(result[0]?.guardian.has_portal_access).toBe(false);
  });

  it("hides health notes unless asked", () => {
    const row = {
      ...learnerRow,
      guardianLinks: [
        link(guardianId, "Akosua", true, now),
      ],
      enrolments: [enrolmentRow],
    };
    const hidden = toLearner(row, false);
    expect(hidden).not.toHaveProperty("health");
    // Browsers get a version, never where the photo is stored.
    expect(hidden.photo_version).toBe("0b7e2c14");
    expect(JSON.stringify(hidden)).not.toContain("r2://");
    expect(learnerSchema.parse(hidden)).toEqual(hidden);

    const shown = toLearner(row, true);
    expect(shown.health).toEqual({ medical_notes: "Asthma: inhaler in bag", special_needs: null });
    expect(shown.current_enrolment?.class_name).toBe("Basic 4 Gold");
    expect(learnerSchema.parse(shown)).toEqual(shown);
  });

  it("prefers the requested year, then the active year, then the latest", () => {
    const base = {
      id: enrolmentId,
      classGroupId: classId,
      educationLevelId: null,
      classGroup: { name: "A" },
      level: null,
    };
    const planned = {
      ...base,
      academicYearId: otherYearId,
      enrolledOn: "2027-09-01",
      academicYear: { status: "planned" },
    };
    const active = {
      ...base,
      academicYearId: yearId,
      enrolledOn: "2026-09-01",
      academicYear: { status: "active" },
    };
    expect(pickCurrentEnrolment([planned, active])?.academic_year_id).toBe(yearId);
    expect(pickCurrentEnrolment([planned, active], otherYearId)?.academic_year_id).toBe(otherYearId);
    expect(pickCurrentEnrolment([])).toBeNull();
  });

  it("builds list rows with the primary guardian's name and phone", () => {
    const item = toLearnerListItem({
      ...learnerRow,
      enrolments: [enrolmentRow],
      guardianLinks: [
        {
          relationship: "mother",
          guardian: guardianRow(guardianId, "Akosua"),
        },
      ],
    });
    expect(item.primary_guardian).toEqual({ name: "Mrs Akosua Mensah", phone: "+233241234567", relationship: "mother" });
    expect(learnerListItemSchema.parse(item)).toEqual(item);
  });
});
