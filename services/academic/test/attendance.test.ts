import type { AttendanceStatus } from "@athena/contracts";
import {
  addDays,
  attendanceActorSchema,
  daysBetween,
  defaultPermissionsForRole,
  hasPermission,
  isWeekend,
  localDate,
  registerDateProblem,
  saveRegisterRequestSchema,
  sessionsFor,
  summariseMarks,
} from "@athena/contracts";
import { describe, expect, it } from "vitest";
import { normaliseMark, statusChanges, unmarkedLearners } from "../src/utils/attendanceRules";

const A = "0190f2b4-7c1a-7d3e-8f00-000000000001";
const B = "0190f2b4-7c1a-7d3e-8f00-000000000002";
const C = "0190f2b4-7c1a-7d3e-8f00-000000000003";

describe("summariseMarks", () => {
  it("counts present, late and remote as attended and leaves out not_expected", () => {
    const summary = summariseMarks([
      "present",
      "late",
      "remote",
      "absent",
      "sick",
      "not_expected",
    ]);
    expect(summary.attended).toBe(3);
    expect(summary.authorised).toBe(1);
    expect(summary.unauthorised).toBe(1);
    expect(summary.counted).toBe(5);
    expect(summary.rate).toBe(60);
  });

  it("rounds the rate to one decimal and is null with nothing counted", () => {
    expect(summariseMarks(["present", "present", "absent"]).rate).toBe(66.7);
    expect(summariseMarks(["not_expected"]).rate).toBeNull();
    expect(summariseMarks([]).rate).toBeNull();
  });
});

describe("register dates", () => {
  it("never allows a future day", () => {
    expect(registerDateProblem("2027-01-12", "2027-01-11", 3, true)).toBe("future");
  });

  it("lets teachers go back only the edit window, managers any past day", () => {
    expect(registerDateProblem("2027-01-08", "2027-01-11", 3, false)).toBeNull();
    expect(registerDateProblem("2027-01-07", "2027-01-11", 3, false)).toBe("outside_window");
    expect(registerDateProblem("2026-10-01", "2027-01-11", 3, true)).toBeNull();
    expect(registerDateProblem("2027-01-10", "2027-01-11", 0, false)).toBe("outside_window");
  });

  it("does date arithmetic in whole calendar days", () => {
    expect(daysBetween("2027-02-27", "2027-03-01")).toBe(2);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(isWeekend("2027-01-09")).toBe(true);
    expect(isWeekend("2027-01-11")).toBe(false);
  });

  it("takes today from the school's time zone, not the server's", () => {
    const now = new Date("2027-01-11T23:30:00Z");
    expect(localDate("Africa/Accra", now)).toBe("2027-01-11");
    expect(localDate("Africa/Lagos", now)).toBe("2027-01-12");
    expect(localDate("America/New_York", now)).toBe("2027-01-11");
    expect(localDate("Not/AZone", now)).toBe("2027-01-11");
  });
});

describe("sessionsFor", () => {
  it("gives one daily register or a morning and afternoon register", () => {
    expect(sessionsFor("once")).toEqual(["daily"]);
    expect(sessionsFor("twice")).toEqual(["morning", "afternoon"]);
  });
});

describe("normaliseMark", () => {
  it("keeps a reason for absences and minutes only for lateness", () => {
    expect(normaliseMark({
      learner_id: A,
      status: "late",
      reason: "transport",
      minutes_late: 15,
      note: null,
    }))
      .toMatchObject({ status: "late", reason: "transport", minutesLate: 15 });
    expect(normaliseMark({
      learner_id: A,
      status: "absent",
      reason: "illness",
      minutes_late: 15,
      note: null,
    }))
      .toMatchObject({ reason: "illness", minutesLate: null });
    expect(normaliseMark({
      learner_id: A,
      status: "present",
      reason: "illness",
      minutes_late: 5,
      note: "ok",
    }))
      .toMatchObject({ reason: null, minutesLate: null, note: "ok" });
  });
});

describe("statusChanges and unmarkedLearners", () => {
  const stored = new Map<string, AttendanceStatus>([
    [A, "absent"],
    [B, "present"],
  ]);

  it("reports only real changes to existing marks", () => {
    const marks = [A, B, C].map((learnerId, index) => ({
      learnerId,
      status: (["excused", "present", "late"] as const)[index]!,
      reason: null,
      minutesLate: null,
      note: null,
    }));
    expect(statusChanges(stored, marks)).toEqual([
      { learnerId: A, from: "absent", to: "excused" },
    ]);
  });

  it("finds roster learners still without a mark", () => {
    expect(unmarkedLearners([A, B, C], stored, [])).toEqual([C]);
    expect(unmarkedLearners([A, B, C], stored, [
      { learner_id: C },
    ])).toEqual([]);
  });
});

describe("register contracts", () => {
  it("refuses the same learner twice in one save", () => {
    const result = saveRegisterRequestSchema.safeParse({
      institution_id: C,
      class_group_id: A,
      date: "2027-01-11",
      version: 0,
      marks: [
        { learner_id: B, status: "present" },
        { learner_id: B, status: "absent" },
      ],
    });
    expect(result.success).toBe(false);
  });

  it("reads the actor flag from a query string", () => {
    const actor = attendanceActorSchema.parse({ actor_user_id: A, actor_scope: "assigned", actor_can_manage: "false" });
    expect(actor.actor_can_manage).toBe(false);
  });

  it("lets teachers take registers and leads manage them", () => {
    expect(hasPermission(defaultPermissionsForRole("teacher"), "attendance.take")).toBe(true);
    expect(hasPermission(defaultPermissionsForRole("teacher"), "attendance.manage")).toBe(false);
    expect(hasPermission(defaultPermissionsForRole("principal"), "attendance.manage")).toBe(true);
    expect(hasPermission(defaultPermissionsForRole("counselor"), "attendance.view")).toBe(true);
    expect(hasPermission(defaultPermissionsForRole("guardian"), "attendance.view")).toBe(false);
  });
});
