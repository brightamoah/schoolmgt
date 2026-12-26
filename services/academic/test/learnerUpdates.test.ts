import type { ImportLearnersValues } from "@athena/contracts";
import type { LearnerForUpdate } from "../src/queries/student/learners";
import { importLearnersWithTenantRequestSchema } from "@athena/contracts";
import { describe, expect, it } from "vitest";
import { isSamePerson, planLearnerUpdate } from "../src/utils/learnerUpdateRules";

const id = (n: number) => `01900000-0000-7000-8000-00000000000${n}`;

function row(learner: Record<string, unknown>, defaulted: string[] = []): ImportLearnersValues["rows"][number] {
  return importLearnersWithTenantRequestSchema.parse({
    tenant_id: id(1),
    institution_id: id(2),
    institution_code: "AKM",
    rows: [
      {
        row: 2,
        learner: {
          first_name: "Ama",
          last_name: "Mensah",
          admission_date: "2020-09-01",
          ...learner,
        },
        defaulted,
      },
    ],
  }).rows[0]!;
}

const stored = {
  id: id(3),
  firstName: "Ama",
  middleName: "Serwaa",
  lastName: "Mensah",
  dateOfBirth: "2015-01-01",
  admissionDate: "2020-09-01",
  residency: "boarding",
  religion: "Christian",
  status: "active",
  leftOn: null,
  guardianLinks: [],
  enrolments: [
    {
      academicYearId: id(4),
      classGroupId: id(5),
      status: "active",
    },
  ],
} as unknown as LearnerForUpdate;

describe("isSamePerson", () => {
  const ama = { firstName: "Ama", lastName: "Mensah", dateOfBirth: "2015-01-01" };

  it("allows a corrected name or a corrected birth date, not both", () => {
    expect(isSamePerson({ ...ama, firstName: " AMA " }, ama)).toBe(true);
    expect(isSamePerson({ ...ama, dateOfBirth: "2015-02-01" }, ama)).toBe(true);
    expect(isSamePerson({ ...ama, firstName: "Amah" }, ama)).toBe(true);
    expect(isSamePerson({ ...ama, firstName: "Kofi", dateOfBirth: "2015-02-01" }, ama)).toBe(false);
  });

  it("never takes one twin for the other", () => {
    expect(isSamePerson({ ...ama, firstName: "Esi" }, ama)).toBe(false);
    expect(isSamePerson({ ...ama, lastName: "Owusu" }, ama)).toBe(true);
  });

  it("needs a birth date to accept another name", () => {
    expect(isSamePerson({ ...ama, firstName: "Kofi", dateOfBirth: null }, { ...ama, dateOfBirth: null })).toBe(false);
    expect(isSamePerson({ firstName: "Kofi", lastName: "Owusu", dateOfBirth: "2015-01-01" }, ama)).toBe(false);
  });
});

describe("planLearnerUpdate", () => {
  it("leaves alone what the row does not say", () => {
    const plan = planLearnerUpdate(
      row({ admission_date: "2026-12-26" }, ["admission_date", "residency"]),
      stored,
      null,
    );
    expect(plan).toEqual({
      values: {},
      guardians: [],
      classGroupId: null,
      changes: [],
    });
  });

  it("changes what is filled in and different", () => {
    const plan = planLearnerUpdate(
      row({
        residency: "day",
        religion: "Muslim",
        middle_name: "Serwaa",
        enrolment: {
          class_group_id: id(6),
        },
      }),
      stored,
      id(4),
    );
    expect(plan.values).toEqual({ religion: "Muslim", residency: "day" });
    expect(plan.changes).toEqual(["religion", "residency", "class"]);
  });

  it("keeps the class of someone who left", () => {
    const plan = planLearnerUpdate(
      row({
        residency: "boarding",
        enrolment: {
          class_group_id: id(6),
        },
      }),
      { ...stored, status: "graduated" },
      id(4),
    );
    expect(plan.changes).toEqual([]);
  });
});
