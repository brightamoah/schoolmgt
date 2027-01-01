import { describe, expect, it } from "vitest";
import {
  activeModules,
  birthdayIn,
  birthdayKeys,
  birthdayQuerySchema,
  hasModule,
  moduleKeySchema,
  moduleOfApi,
  moduleOfPage,
  modulesOffAtStart,
  setSchoolModulesRequestSchema,
} from "../src";

const ID = "0190f2b4-7c1a-7d3e-8f00-000000000001";

describe("modules of a school", () => {
  it("are on unless the school or the system owner switched them off", () => {
    expect(activeModules([], [])).toEqual(moduleKeySchema.options);
    expect(activeModules(["fees"], ["timetable"])).toEqual([
      "admissions",
      "attendance",
      "assessment",
      "announcements",
      "requests",
    ]);
  });

  it("count as on for a school kept by an older version", () => {
    expect(hasModule({}, "fees")).toBe(true);
    expect(hasModule(null, "fees")).toBe(true);
    expect(hasModule({ modules: [] }, "fees")).toBe(false);
  });

  it("start with what schools of a kind use", () => {
    expect(modulesOffAtStart("early_years", [])).toEqual(["timetable", "assessment"]);
    expect(modulesOffAtStart("basic", ["creche", "nursery"])).toEqual(["timetable", "assessment"]);
    expect(modulesOffAtStart("basic", ["nursery", "primary"])).toEqual([]);
    expect(modulesOffAtStart("university", ["tertiary"])).toEqual(["attendance"]);
  });

  it("know their addresses, also below a learner or a family", () => {
    expect(moduleOfApi("/api/fees/invoices/1")).toBe("fees");
    expect(moduleOfApi("/api/learners/1/attendance")).toBe("attendance");
    expect(moduleOfApi("/api/learners/1/report")).toBe("assessment");
    expect(moduleOfApi("/api/family/learners/1/invoices")).toBe("fees");
    expect(moduleOfApi("/api/family/learners/1/absences/2")).toBe("attendance");
    expect(moduleOfApi("/api/admissions/intakes")).toBe("admissions");
    expect(moduleOfApi("/api/announcements")).toBe("announcements");
  });

  it("leave the core alone", () => {
    for (const path of [
      "/api/learners/1",
      "/api/schedule/week",
      "/api/schedule/activities",
      "/api/academics/classes",
      "/api/dashboard",
      "/api/family/learners/1/schedule",
    ]) {
      expect(moduleOfApi(path)).toBeNull();
    }
    expect(moduleOfPage("/schedule")).toBeNull();
    expect(moduleOfPage("/settings")).toBeNull();
    expect(moduleOfPage("/schedule/timetable")).toBe("timetable");
    expect(moduleOfPage("/settings/invoices")).toBe("fees");
    expect(moduleOfPage("/fees")).toBe("fees");
  });

  it("are saved once each", () => {
    expect(setSchoolModulesRequestSchema.parse({
      modules: ["fees", "admissions", "fees"],
    }).modules).toEqual(["admissions", "fees"]);
    expect(setSchoolModulesRequestSchema.safeParse({
      modules: ["payroll"],
    }).success).toBe(false);
  });
});

describe("birthdays", () => {
  it("are found across the new year", () => {
    expect(birthdayIn("2015-12-30", "2026-12-28", "2027-01-05")).toBe("2026-12-30");
    expect(birthdayIn("2015-01-02", "2026-12-28", "2027-01-05")).toBe("2027-01-02");
    expect(birthdayIn("2015-02-02", "2026-12-28", "2027-01-05")).toBeNull();
  });

  it("of 29 February are on the 28th in other years", () => {
    expect(birthdayKeys("2027-02-27", "2027-03-01")).toEqual(["02-27", "02-28", "02-29", "03-01"]);
    expect(birthdayKeys("2028-02-28", "2028-03-01")).toEqual(["02-28", "02-29", "03-01"]);
    expect(birthdayIn("2016-02-29", "2027-02-01", "2027-02-28")).toBe("2027-02-28");
    expect(birthdayIn("2016-02-29", "2028-02-01", "2028-02-29")).toBe("2028-02-29");
  });

  it("do not count the day somebody was born later than", () => {
    expect(birthdayIn("2027-06-01", "2026-06-01", "2026-06-30")).toBeNull();
  });

  it("are asked for at most two months at once", () => {
    expect(birthdayQuerySchema.safeParse({ institution_id: ID, from: "2027-01-01", to: "2027-01-31" }).success).toBe(true);
    expect(birthdayQuerySchema.safeParse({ institution_id: ID, from: "2027-01-01", to: "2027-06-01" }).success).toBe(false);
  });
});
