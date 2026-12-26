import type { StoredMark } from "../src/utils/assessmentRules";
import { assessmentActorSchema, defaultPermissionsForRole, hasPermission, saveMarkSheetRequestSchema } from "@athena/contracts";
import { describe, expect, it } from "vitest";
import { markChanges, marksValid, splitSheetEntries, unmarkedAfterSave } from "../src/utils/assessmentRules";

const A = "0190f2b4-7c1a-7d3e-8f00-000000000001";
const B = "0190f2b4-7c1a-7d3e-8f00-000000000002";
const C = "0190f2b4-7c1a-7d3e-8f00-000000000003";
const SCHOOL = "0190f2b4-7c1a-7d3e-8f00-000000000009";

describe("splitSheetEntries", () => {
  it("saves scores and flags and removes entries with neither", () => {
    const { upserts, removals } = splitSheetEntries([
      {
        learner_id: A,
        score: 18,
        flag: null,
        comment: "Good work",
      },
      {
        learner_id: B,
        score: null,
        flag: "absent",
        comment: null,
      },
      {
        learner_id: C,
        score: null,
        flag: null,
        comment: null,
      },
    ]);
    expect(upserts).toEqual([
      {
        learnerId: A,
        score: 18,
        flag: null,
        comment: "Good work",
      },
      {
        learnerId: B,
        score: null,
        flag: "absent",
        comment: null,
      },
    ]);
    expect(removals).toEqual([C]);
  });
});

describe("marksValid", () => {
  it("refuses scores above the maximum", () => {
    expect(marksValid([
      {
        learnerId: A,
        score: 20,
        flag: null,
        comment: null,
      },
    ], 20)).toBe(true);
    expect(marksValid([
      {
        learnerId: A,
        score: 20.5,
        flag: null,
        comment: null,
      },
    ], 20)).toBe(false);
    expect(marksValid([
      {
        learnerId: A,
        score: null,
        flag: "exempt",
        comment: null,
      },
    ], 20)).toBe(true);
  });
});

describe("markChanges", () => {
  const stored = new Map<string, StoredMark>([
    [
      A,
      { score: 12, flag: null },
    ],
    [
      B,
      { score: null, flag: "absent" },
    ],
  ]);

  it("reports score and flag changes only, not new marks or comments", () => {
    const changes = markChanges(stored, [
      {
        learnerId: A,
        score: 12,
        flag: null,
        comment: "now with a comment",
      },
      {
        learnerId: B,
        score: 9,
        flag: null,
        comment: null,
      },
      {
        learnerId: C,
        score: 15,
        flag: null,
        comment: null,
      },
    ]);
    expect(changes).toEqual([
      {
        learnerId: B,
        from: { score: null, flag: "absent" },
        to: { score: 9, flag: null },
      },
    ]);
  });
});

describe("unmarkedAfterSave", () => {
  it("counts stored and new marks and drops removed ones", () => {
    const stored = new Map([
      [A, true],
    ]);
    expect(unmarkedAfterSave([A, B, C], stored, [
      { learnerId: B },
    ], [])).toEqual([C]);
    expect(unmarkedAfterSave([A, B, C], stored, [
      { learnerId: B },
      { learnerId: C },
    ], [A])).toEqual([A]);
  });
});

describe("assessment contracts", () => {
  it("refuses the same learner twice and a score with a flag", () => {
    const base = { institution_id: SCHOOL, version: 1 };
    expect(saveMarkSheetRequestSchema.safeParse({
      ...base,
      marks: [
        { learner_id: A, score: 1 },
        { learner_id: A, score: 2 },
      ],
    }).success).toBe(false);
    expect(saveMarkSheetRequestSchema.safeParse({
      ...base,
      marks: [
        { learner_id: A, score: 1, flag: "absent" },
      ],
    }).success).toBe(false);
    expect(saveMarkSheetRequestSchema.parse({ ...base, marks: [] })).toMatchObject({ publish: false, correction_reason: null });
  });

  it("reads the actor flag from a query string", () => {
    expect(assessmentActorSchema.parse({ actor_user_id: A, actor_scope: "assigned", actor_can_manage: "false" }).actor_can_manage).toBe(false);
  });

  it("lets teachers enter marks, leads manage and auditors only read", () => {
    expect(hasPermission(defaultPermissionsForRole("teacher"), "assessment.enter")).toBe(true);
    expect(hasPermission(defaultPermissionsForRole("teacher"), "assessment.manage")).toBe(false);
    expect(hasPermission(defaultPermissionsForRole("principal"), "assessment.manage")).toBe(true);
    expect(hasPermission(defaultPermissionsForRole("auditor"), "assessment.view")).toBe(true);
    expect(hasPermission(defaultPermissionsForRole("auditor"), "assessment.enter")).toBe(false);
  });
});
