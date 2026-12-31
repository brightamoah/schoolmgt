import type { MembershipRole } from "@athena/contracts";
import { defaultPermissionsForRole, staffRoles } from "@athena/contracts";
import { describe, expect, it } from "vitest";
import {
  escapeLikePattern,
  invitationStatus,
  isUniqueViolation,
  memberChangeDenial,
  removesActiveTenantAdmin,
  rolesForGroup,
  toContainsPattern,
  toInvitation,
} from "../src/utils/people";

const ACTOR = "0190a5b0-0000-7000-8000-000000000001";
const TARGET = "0190a5b0-0000-7000-8000-000000000002";

describe("search patterns", () => {
  it("escapes like wildcards and the escape character", () => {
    expect(escapeLikePattern("50%_off\\now")).toBe("50\\%\\_off\\\\now");
  });

  it("wraps trimmed input and ignores blanks", () => {
    expect(toContainsPattern("  ama_k ")).toBe("%ama\\_k%");
    expect(toContainsPattern("   ")).toBeUndefined();
    expect(toContainsPattern(undefined)).toBeUndefined();
  });
});

describe("rolesForGroup", () => {
  it("maps groups to roles", () => {
    expect(rolesForGroup("all")).toBeUndefined();
    expect(rolesForGroup("staff")).toBe(staffRoles);
    expect(rolesForGroup("guardians")).toEqual(["guardian"]);
    expect(rolesForGroup("learners")).toEqual(["learner"]);
  });
});

describe("invitationStatus", () => {
  const now = new Date("2026-12-01T12:00:00Z");
  const future = new Date("2026-12-05T12:00:00Z");
  const past = new Date("2026-11-30T12:00:00Z");

  it("derives each status", () => {
    expect(invitationStatus({ acceptedAt: null, revokedAt: null, expiresAt: future }, now)).toBe("pending");
    expect(invitationStatus({ acceptedAt: null, revokedAt: null, expiresAt: past }, now)).toBe("expired");
    expect(invitationStatus({ acceptedAt: null, revokedAt: null, expiresAt: now }, now)).toBe("expired");
    expect(invitationStatus({ acceptedAt: past, revokedAt: null, expiresAt: past }, now)).toBe("accepted");
    expect(invitationStatus({ acceptedAt: null, revokedAt: past, expiresAt: future }, now)).toBe("revoked");
  });

  it("maps a row for the API", () => {
    const row = {
      id: TARGET,
      email: "ama@akoma.localhost",
      name: "Ama Mensah",
      role: "teacher" as const,
      acceptedAt: null,
      revokedAt: null,
      expiresAt: future,
      lastSentAt: past,
      createdAt: past,
      subjectId: null,
      institutionIds: [],
    };
    expect(toInvitation(row, "Kofi Boateng", now)).toMatchObject({
      status: "pending",
      invited_by: "Kofi Boateng",
      expires_at: future.toISOString(),
    });
  });
});

function actorWith(role: MembershipRole, permissions = defaultPermissionsForRole(role)) {
  return { role, permissions };
}

describe("memberChangeDenial", () => {
  const base = {
    actorUserId: ACTOR,
    actor: actorWith("tenant_admin"),
    targetUserId: TARGET,
    currentRole: "teacher" as const,
    currentPermissions: defaultPermissionsForRole("teacher"),
    currentStatus: "active" as const,
  };

  it("allows an admin to change another member", () => {
    expect(memberChangeDenial({ ...base, nextRole: "principal" })).toBeNull();
    expect(memberChangeDenial(base)).toBeNull();
  });

  it("requires people.manage", () => {
    expect(memberChangeDenial({
      ...base,
      actor: actorWith("principal"),
    })).toBe("FORBIDDEN");
  });

  it("blocks self changes and pending members", () => {
    expect(memberChangeDenial({ ...base, targetUserId: ACTOR })).toBe("SELF_CHANGE");
    expect(memberChangeDenial({ ...base, currentStatus: "invited" })).toBe("MEMBER_PENDING");
  });

  it("reserves the tenant admin role for tenant admins", () => {
    const institutionAdmin = {
      ...base,
      actor: actorWith("institution_admin"),
    };
    expect(memberChangeDenial({ ...institutionAdmin, nextRole: "tenant_admin" })).toBe("ROLE_NOT_ALLOWED");
    expect(memberChangeDenial({ ...institutionAdmin, currentRole: "tenant_admin" })).toBe("ROLE_NOT_ALLOWED");
    expect(
      memberChangeDenial({ ...institutionAdmin, currentRole: "tenant_admin", nextRole: "teacher" }),
    ).toBe("ROLE_NOT_ALLOWED");
    expect(memberChangeDenial({ ...institutionAdmin, nextRole: "registrar" })).toBeNull();
  });

  it("never lets anyone hand out or change more access than they hold", () => {
    const helper = {
      ...base,
      actor: actorWith("staff", ["people.view", "people.manage"]),
    };
    expect(memberChangeDenial(helper)).toBe("ROLE_NOT_ALLOWED");
    expect(memberChangeDenial({
      ...helper,
      currentRole: "staff",
      currentPermissions: [],
      nextRole: "principal",
      nextPermissions: defaultPermissionsForRole("principal"),
    })).toBe("ROLE_NOT_ALLOWED");
    expect(memberChangeDenial({
      ...helper,
      currentRole: "staff",
      currentPermissions: [],
      nextRole: "guardian",
      nextPermissions: [],
    })).toBeNull();
  });

  it("never grants the integration role", () => {
    expect(memberChangeDenial({ ...base, nextRole: "integration" })).toBe("ROLE_NOT_ALLOWED");
  });
});

describe("removesActiveTenantAdmin", () => {
  it("detects demotion and disabling of an active tenant admin only", () => {
    const admin = { currentRole: "tenant_admin" as const, currentStatus: "active" as const };
    expect(removesActiveTenantAdmin({ ...admin, nextRole: "teacher" })).toBe(true);
    expect(removesActiveTenantAdmin({ ...admin, nextStatus: "disabled" })).toBe(true);
    expect(removesActiveTenantAdmin({ ...admin, nextRole: "tenant_admin", nextStatus: "active" })).toBe(false);
    expect(removesActiveTenantAdmin({ ...admin, currentStatus: "disabled", nextStatus: "active" })).toBe(false);
    expect(
      removesActiveTenantAdmin({ currentRole: "teacher", currentStatus: "active", nextStatus: "disabled" }),
    ).toBe(false);
  });
});

describe("isUniqueViolation", () => {
  it("finds the code directly or on a wrapped cause", () => {
    expect(isUniqueViolation({ code: "23505" })).toBe(true);
    expect(isUniqueViolation(new Error("wrapped", {
      cause: { code: "23505" },
    }))).toBe(true);
    expect(isUniqueViolation({ code: "23503" })).toBe(false);
    expect(isUniqueViolation(null)).toBe(false);
  });
});
