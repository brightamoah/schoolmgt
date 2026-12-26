import { describe, expect, it } from "vitest";
import {
  coversPermissions,
  customisableRoleSchema,
  defaultPermissionsForRole,
  effectivePermissions,
  permissionSchema,
  permissionsForRole,
  saveCustomRoleRequestSchema,
  withNeededPermissions,
  withoutPermission,
} from "../src";

describe("effectivePermissions", () => {
  it("adds custom roles to the built-in role", () => {
    const granted = effectivePermissions("librarian", [], [
      {
        permissions: ["finance.view"],
      },
      {
        permissions: ["finance.view", "finance.collect"],
      },
    ]);
    expect(granted).toEqual([
      "organisation.view",
      "academics.view",
      "finance.view",
      "finance.collect",
    ]);
  });

  it("uses the tenant's version of a built-in role", () => {
    const overrides = [
      {
        system_role: "teacher" as const,
        permissions: ["academics.view" as const],
      },
    ];
    expect(effectivePermissions("teacher", overrides, [])).toEqual(["academics.view"]);
    expect(effectivePermissions("principal", overrides, [])).toEqual([
      ...defaultPermissionsForRole("principal"),
    ]);
  });

  it("gives plain staff only what their custom roles allow", () => {
    expect(effectivePermissions("staff", [], [])).toEqual([]);
    expect(effectivePermissions("staff", [], [
      {
        permissions: ["people.view"],
      },
    ])).toEqual(["people.view"]);
  });

  it("never gives families or integrations staff access", () => {
    for (const role of ["guardian", "learner", "integration"] as const) {
      expect(effectivePermissions(role, [
        {
          system_role: role,
          permissions: ["people.manage"],
        },
      ], [
        {
          permissions: ["settings.manage"],
        },
      ])).toEqual([]);
    }
  });

  it("keeps every permission on the tenant admin", () => {
    expect(permissionsForRole("tenant_admin", [])).toEqual(permissionSchema.options);
    expect(customisableRoleSchema.safeParse("tenant_admin").success).toBe(false);
  });
});

describe("role requests", () => {
  it("removes duplicates and needs a permission", () => {
    expect(saveCustomRoleRequestSchema.parse({
      name: " Fees desk ",
      permissions: ["finance.collect", "finance.view", "finance.view"],
    })).toEqual({
      name: "Fees desk",
      description: null,
      permissions: [
        "academics.view",
        "learners.view",
        "finance.view",
        "finance.collect",
      ],
    });
    expect(saveCustomRoleRequestSchema.safeParse({ name: "Empty", permissions: [] }).success).toBe(false);
  });

  it("adds what a permission needs and removes what needed it", () => {
    expect(withNeededPermissions(["learners.manage"])).toEqual(["academics.view", "learners.view", "learners.manage"]);
    expect(withoutPermission(["academics.view", "learners.view", "learners.manage"], "learners.view"))
      .toEqual(["academics.view"]);
  });

  it("keeps the default roles complete", () => {
    for (const role of customisableRoleSchema.options) {
      const permissions = defaultPermissionsForRole(role);
      expect(coversPermissions(permissions, withNeededPermissions(permissions)), role).toBe(true);
    }
  });

  it("compares access", () => {
    expect(coversPermissions(["people.view"], [])).toBe(true);
    expect(coversPermissions(["people.view"], ["people.view", "people.manage"])).toBe(false);
  });
});
