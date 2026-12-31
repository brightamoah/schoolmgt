import type { FeesPack, LearnersPack } from "../src";
import { describe, expect, it } from "vitest";
import {
  balanceAfter,
  createLearnerRequestSchema,
  learnerListFromPack,
  learnersPackPageResponseSchema,
  learnersPackWithHealthResponseSchema,
  receiptFits,
  receiptValidity,
  rosterFromPack,
  updateLearnerRequestSchema,
} from "../src";

const id = (n: number) => `0190f2b4-7c1a-7d3e-8f00-${String(n).padStart(12, "0")}`;
const SCHOOL = id(1);
const GOLD = id(2);
const YEAR = id(3);

function learner(n: number, first: string, last: string, more: Partial<LearnersPack["learners"][number]> = {}): LearnersPack["learners"][number] {
  return {
    id: id(n),
    institution_id: SCHOOL,
    admission_number: `ALC/2026/${String(n).padStart(4, "0")}`,
    first_name: first,
    middle_name: null,
    last_name: last,
    preferred_name: null,
    date_of_birth: "2016-03-01",
    sex: "female",
    status: "active",
    status_reason: null,
    residency: "day",
    house_id: null,
    photo_version: null,
    current_enrolment: null,
    admission_date: "2026-09-01",
    left_on: null,
    nationality: "GH",
    national_id: null,
    religion: null,
    home_language: null,
    previous_school: null,
    exam_index_number: null,
    has_portal_access: false,
    version: 1,
    created_at: "2026-09-01T08:00:00.000Z",
    guardians: [],
    enrolments: [],
    ...more,
  };
}

function inGold(n: number): Partial<LearnersPack["learners"][number]> {
  return {
    enrolments: [
      {
        id: id(n + 500),
        learner_id: id(n),
        academic_year_id: YEAR,
        academic_year_name: "2026/27",
        class_group_id: GOLD,
        class_name: "Basic 4 Gold",
        education_level_id: null,
        level_name: null,
        programme_id: null,
        programme_name: null,
        status: "active",
        enrolled_on: "2026-09-01",
        left_on: null,
        reason: null,
      },
    ],
  };
}

const pack: LearnersPack = {
  institution_id: SCHOOL,
  every_learner: true,
  next: null,
  classes: [
    {
      id: GOLD,
      academic_year_id: YEAR,
      capacity: 30,
      year_closed: false,
    },
  ],
  learners: [
    learner(12, "Yaw", "Mensah", { status: "suspended", sex: "male" }),
    learner(11, "Adwoa", "Boateng", inGold(11)),
    learner(13, "Esi", "Boateng"),
  ],
};
function names(query: Record<string, string>) {
  return learnerListFromPack(pack, { institution_id: SCHOOL, ...query })?.data.map(item => item.first_name);
}

describe("learners on a device", () => {
  it("are listed like the server lists them", () => {
    expect(names({})).toEqual(["Adwoa", "Esi", "Yaw"]);
    expect(names({ status: "active" })).toEqual(["Adwoa", "Esi"]);
    expect(names({ sex: "male" })).toEqual(["Yaw"]);
    expect(names({ search: "boat esi" })).toEqual(["Esi"]);
    expect(names({ class_group_id: GOLD })).toEqual(["Adwoa"]);
    expect(names({ not_enrolled_in_year_id: YEAR, status: "active" })).toEqual(["Esi"]);
  });

  it("come in pages", () => {
    const page = learnerListFromPack(pack, { institution_id: SCHOOL, page: "2", page_size: "2" });
    expect(page?.data.map(item => item.first_name)).toEqual(["Yaw"]);
    expect(page?.meta.total).toBe(3);
  });

  it("never pretend that nobody has left", () => {
    expect(names({ status: "graduated" })).toBeUndefined();
  });

  it("fill the list of a class, but only of a class that is here", () => {
    expect(rosterFromPack(pack, GOLD)?.learners.map(item => item.first_name)).toEqual(["Adwoa"]);
    expect(rosterFromPack(pack, id(99))).toBeNull();
  });

  it("have health notes only for an approved device, whatever the service says", () => {
    const answer = {
      data: {
        ...pack,
        learners: [
          {
            ...pack.learners[0],
            health: { medical_notes: "Asthma", special_needs: null },
          },
        ],
      },
    };
    expect(JSON.stringify(learnersPackPageResponseSchema.parse(answer))).not.toContain("Asthma");
    expect(JSON.stringify(learnersPackWithHealthResponseSchema.parse(answer))).toContain("Asthma");
  });
});

describe("learners sent by a device", () => {
  const details = { first_name: "Kofi", last_name: "Asante", admission_date: "2026-09-01" };
  const change = {
    id: id(70),
    made_by: id(71),
    made_at: "2026-09-01T08:00:00.000Z",
  };

  it("need an ID of their own", () => {
    expect(createLearnerRequestSchema.safeParse({ ...details, institution_id: SCHOOL, change }).success).toBe(false);
    expect(createLearnerRequestSchema.safeParse({
      ...details,
      institution_id: SCHOOL,
      change,
      id: id(72),
    }).success).toBe(true);
  });

  it("leave health notes alone unless they are sent", () => {
    const update = { ...details, admission_number: "ALC/2026/0001" };
    expect(updateLearnerRequestSchema.parse(update).medical_notes).toBeUndefined();
    expect(updateLearnerRequestSchema.parse({ ...update, medical_notes: "" }).medical_notes).toBeNull();
  });
});

describe("balances on a device", () => {
  const balance: Pick<FeesPack["learners"][number], "owed_minor" | "credit_minor"> = { owed_minor: 5000, credit_minor: 100 };

  it("count money that waits to be sent", () => {
    expect(balanceAfter(balance, 0)).toEqual(balance);
    expect(balanceAfter(balance, 2000)).toEqual({ owed_minor: 3000, credit_minor: 100 });
    expect(balanceAfter(balance, 6000)).toEqual({ owed_minor: 0, credit_minor: 1100 });
  });
});

describe("receipt numbers on a device", () => {
  it("only fit the year or month in their text", () => {
    expect(receiptValidity({ pattern: "RCT/{NUMBER}" })).toBe("always");
    expect(receiptValidity({ pattern: "RCT/{YEAR}/{NUMBER}" })).toBe("year");
    expect(receiptValidity({ pattern: "RCT/{YY}{MONTH}/{NUMBER}" })).toBe("month");
    expect(receiptFits("always", "2026-12-31", "2027-01-01")).toBe(true);
    expect(receiptFits("year", "2026-12-31", "2027-01-01")).toBe(false);
    expect(receiptFits("year", "2026-01-31", "2026-12-01")).toBe(true);
    expect(receiptFits("month", "2026-11-30", "2026-12-01")).toBe(false);
  });
});
