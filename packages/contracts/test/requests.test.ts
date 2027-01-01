import { describe, expect, it } from "vitest";
import { decideRequestSchema, managersOf, mayDecide, requestTypeInputSchema, stepsFor } from "../src";

const ID = "0190f2b4-7c1a-7d3e-8f00-000000000001";
const chart = [
  {
    id: "head",
    parent_id: null,
    holders: ["ama"],
  },
  { id: "deputy", parent_id: "head", holders: [] as string[] },
  {
    id: "teacher",
    parent_id: "deputy",
    holders: ["kofi", "esi"],
  },
];

describe("who somebody reports to", () => {
  it("is the nearest position above that somebody holds", () => {
    expect(managersOf("kofi", chart)).toEqual(["ama"]);
  });

  it("is nobody at the top, or without a position", () => {
    expect(managersOf("ama", chart)).toEqual([]);
    expect(managersOf("yaw", chart)).toEqual([]);
  });

  it("is never the person themselves, and survives a circle", () => {
    expect(managersOf("kofi", [
      {
        id: "a",
        parent_id: "b",
        holders: ["kofi"],
      },
      {
        id: "b",
        parent_id: "a",
        holders: ["kofi"],
      },
    ])).toEqual([]);
  });
});

describe("the steps of a request", () => {
  const steps = [
    { min_amount_minor: null },
    { min_amount_minor: 50_000 },
  ];

  it("depend on the amount", () => {
    expect(stepsFor(steps, null)).toHaveLength(1);
    expect(stepsFor(steps, 49_999)).toHaveLength(1);
    expect(stepsFor(steps, 50_000)).toHaveLength(2);
  });

  const type = { institution_id: ID, name: "Repairs", asks_amount: true };
  it("include one that decides every request", () => {
    expect(requestTypeInputSchema.safeParse({
      ...type,
      steps: [
        { approver: "manager", min_amount_minor: 100 },
      ],
    }).success).toBe(false);
    expect(requestTypeInputSchema.safeParse({
      ...type,
      steps: [
        { approver: "manager" },
      ],
    }).success).toBe(true);
  });

  it("say who decides, and nothing else", () => {
    expect(requestTypeInputSchema.safeParse({
      ...type,
      steps: [
        { approver: "person" },
      ],
    }).success).toBe(false);
    expect(requestTypeInputSchema.safeParse({
      ...type,
      steps: [
        { approver: "person", user_id: ID },
      ],
    }).success).toBe(true);
    expect(requestTypeInputSchema.safeParse({
      ...type,
      steps: [
        { approver: "role", system_role: "bursar" },
      ],
    }).success).toBe(true);
    expect(requestTypeInputSchema.safeParse({
      ...type,
      steps: [
        { approver: "manager", user_id: ID },
      ],
    }).success).toBe(false);
  });
});

describe("deciding", () => {
  const open = {
    actorId: "ama",
    requesterId: "kofi",
    approverIds: ["ama"],
    standsInFor: [],
    managesRequests: false,
  };

  it("is for the people of the step", () => {
    expect(mayDecide(open)).toBe(true);
    expect(mayDecide({ ...open, actorId: "esi" })).toBe(false);
  });

  it("is never for the person who asked, whatever else they are", () => {
    expect(mayDecide({
      ...open,
      actorId: "kofi",
      managesRequests: true,
      standsInFor: ["ama"],
    })).toBe(false);
  });

  it("can be done by a stand-in or a manager of requests", () => {
    expect(mayDecide({
      ...open,
      actorId: "esi",
      standsInFor: ["ama"],
    })).toBe(true);
    expect(mayDecide({ ...open, actorId: "esi", managesRequests: true })).toBe(true);
  });

  it("needs a reason to decline", () => {
    expect(decideRequestSchema.safeParse({ approve: false, comment: " " }).success).toBe(false);
    expect(decideRequestSchema.safeParse({ approve: false, comment: "Too late" }).success).toBe(true);
    expect(decideRequestSchema.safeParse({ approve: true }).success).toBe(true);
  });
});
