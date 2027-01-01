import type { RequestRow, SchoolStaff } from "../src/queries/workflow/requests";
import type { MembershipAccess } from "../src/utils/access";
import { describe, expect, it } from "vitest";
import { memberPermissions, permissionsAt, permissionsBySchool } from "../src/utils/access";
import { approversOf, maySee } from "../src/utils/requests";

function member(userId: string, role: string, assignments: { roleId: string; institutionIds: string[] }[] = []) {
  return {
    userId,
    role,
    user: { name: userId, email: `${userId}@akoma.localhost` },
    roleAssignments: assignments,
  };
}
const staff = [
  member("ama", "principal"),
  member("kofi", "teacher"),
  member("esi", "bursar", [
    {
      roleId: "buyer",
      institutionIds: ["a"],
    },
  ]),
  member("yaw", "teacher", [
    {
      roleId: "buyer",
      institutionIds: ["b"],
    },
  ]),
] as unknown as SchoolStaff;
const chart = [
  {
    id: "head",
    parent_id: null,
    holders: ["ama", "left"],
  },
  {
    id: "bursary",
    parent_id: "head",
    holders: ["esi"],
  },
  {
    id: "teaching",
    parent_id: "head",
    holders: ["kofi"],
  },
];
const nobody = {
  positionId: null,
  roleId: null,
  systemRole: null,
  userId: null,
};
function of(step: object, requesterId = "kofi") {
  return approversOf({
    ...nobody,
    ...step,
  } as Parameters<typeof approversOf>[0], {
    requesterId,
    staff,
    chart,
    institutionId: "a",
  });
}

describe("who decides a step", () => {
  it("is found in the organogram, the roles of the school or by name", () => {
    expect(of({ approver: "manager" })).toEqual(["ama"]);
    expect(of({ approver: "position", positionId: "bursary" })).toEqual(["esi"]);
    expect(of({ approver: "role", systemRole: "bursar" })).toEqual(["esi"]);
    expect(of({ approver: "person", userId: "esi" })).toEqual(["esi"]);
  });

  it("only counts a role where it was given", () => {
    expect(of({ approver: "role", roleId: "buyer" })).toEqual(["esi"]);
  });

  it("is who they report to when it would be themselves", () => {
    expect(of({ approver: "position", positionId: "bursary" }, "esi")).toEqual(["ama"]);
    expect(of({ approver: "person", userId: "ama" }, "ama")).toEqual([]);
  });

  it("leaves out people who left", () => {
    expect(of({ approver: "position", positionId: "head" })).toEqual(["ama"]);
    expect(of({ approver: "person", userId: "left" })).toEqual([]);
  });
});

it("shows a request only to the people it concerns", () => {
  const row = {
    requesterUserId: "kofi",
    steps: [
      {
        approverUserIds: ["ama"],
        decidedByUserId: null,
      },
    ],
  } as unknown as RequestRow;
  const actor = (id: string, extra = {}) => ({
    id,
    managesRequests: false,
    standsInFor: [],
    ...extra,
  });
  expect(maySee(row, actor("kofi"))).toBe(true);
  expect(maySee(row, actor("ama"))).toBe(true);
  expect(maySee(row, actor("yaw"))).toBe(false);
  expect(maySee(row, actor("yaw", {
    standsInFor: ["ama"],
  }))).toBe(true);
  expect(maySee(row, actor("yaw", { managesRequests: true }))).toBe(true);
});

describe("roles per school", () => {
  const access = (role: string, institutionIds: string[]): MembershipAccess => ({
    role: role as MembershipAccess["role"],
    institutionIds: ["a", "b"],
    roleOverride: null,
    roleAssignments: [
      {
        institutionIds,
        role: {
          id: "r",
          name: "Cashier",
          permissions: ["finance.view", "finance.collect"],
        },
      },
    ],
  });

  it("count in the chosen school only", () => {
    const teacher = access("teacher", ["a"]);
    expect(permissionsAt(teacher, "a")).toContain("finance.collect");
    expect(permissionsAt(teacher, "b")).not.toContain("finance.collect");
    expect(permissionsAt(teacher, "b")).toContain("attendance.take");
    expect(Object.keys(permissionsBySchool(teacher)!)).toEqual(["a", "b"]);
  });

  it("are the same everywhere when no school was chosen", () => {
    expect(permissionsBySchool(access("teacher", []))).toBeNull();
    expect(permissionsAt(access("teacher", []), "b")).toContain("finance.collect");
  });

  it("do not count in a school somebody left", () => {
    expect(memberPermissions(access("teacher", ["c"]))).not.toContain("finance.collect");
  });

  it("change nothing for a tenant administrator", () => {
    expect(permissionsBySchool(access("tenant_admin", ["a"]))).toBeNull();
  });
});
