import type { DeviceRow } from "../src/queries/identity/devices";
import { describe, expect, it } from "vitest";
import { requireAboveDevice, toMemberDevice } from "../src/utils/devices";

const id = (n: number) => `0190f2b4-7c1a-7d3e-8f00-${String(n).padStart(12, "0")}`;
const seen = new Date("2026-12-30T08:00:00.000Z");

function device(role: string, extra: Partial<DeviceRow> = {}) {
  return {
    id: id(1),
    userId: id(2),
    userAgent: "Edge",
    lastSeenAt: seen,
    healthApprovedAt: null,
    clearedAt: null,
    wipedAt: null,
    user: {
      name: "Ama Mensah",
      memberships: [
        { role, roleOverride: null, roleAssignments: [] },
      ],
    },
    ...extra,
  } as unknown as DeviceRow;
}

describe("a person's device", () => {
  it("is in use, being cleared, or cleared", () => {
    expect(toMemberDevice(device("teacher")).state).toBe("active");
    expect(toMemberDevice(device("teacher", { clearedAt: seen })).state).toBe("clearing");
    expect(toMemberDevice(device("teacher", { clearedAt: seen, wipedAt: seen })).state).toBe("cleared");
  });

  it("can only be allowed health notes for people who may read them", () => {
    expect(toMemberDevice(device("registrar")).sees_health).toBe(true);
    expect(toMemberDevice(device("teacher")).sees_health).toBe(false);
  });

  it("cannot be cleared by somebody with less access", () => {
    expect(() => requireAboveDevice(["people.manage"], device("tenant_admin"))).toThrow();
    expect(() => requireAboveDevice(["people.manage", "learners.view"], device("guardian"))).not.toThrow();
  });
});
