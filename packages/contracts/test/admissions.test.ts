import { describe, expect, it } from "vitest";
import { acceptsApplications, applicationMoves, applicationStatusSchema } from "../src";

describe("admissions rules", () => {
  it("accepts applications only while open and within the dates", () => {
    const intake = { status: "open" as const, opens_on: "2026-09-01", closes_on: "2026-12-01" };
    expect(acceptsApplications(intake, "2026-09-01")).toBe(true);
    expect(acceptsApplications(intake, "2026-12-01")).toBe(true);
    expect(acceptsApplications(intake, "2026-12-02")).toBe(false);
    expect(acceptsApplications({ ...intake, status: "draft" }, "2026-10-01")).toBe(false);
  });

  it("never lets a family offer itself a place or anyone skip enrolment", () => {
    for (const status of applicationStatusSchema.options) {
      expect(applicationMoves(status, "family")).not.toContain("offered");
      expect(applicationMoves(status, "staff")).not.toContain("enrolled");
    }
    expect(applicationMoves("enrolled", "staff")).toEqual([]);
    expect(applicationMoves("submitted", "family")).toEqual(["withdrawn"]);
  });
});
