import { dashboardWithTenantQuerySchema, schoolDashboardSchema } from "@athena/contracts";
import { describe, expect, it } from "vitest";
import { buildAttendanceTrend, sexBreakdown } from "../src/utils/dashboard";

describe("dashboard aggregation", () => {
  it("builds one trend point per day, oldest first, with the attendance rate", () => {
    const trend = buildAttendanceTrend([
      { date: "2026-12-15", status: "present", marks: 18 },
      { date: "2026-12-14", status: "present", marks: 9 },
      { date: "2026-12-14", status: "absent", marks: 1 },
      { date: "2026-12-15", status: "late", marks: 2 },
      { date: "2026-12-15", status: "sick", marks: 1 },
      { date: "2026-12-15", status: "absent", marks: 1 },
      { date: "2026-12-15", status: "not_expected", marks: 3 },
    ]);

    expect(trend.map(point => point.date)).toEqual(["2026-12-14", "2026-12-15"]);
    expect(trend[0]).toMatchObject({
      attended: 9,
      unauthorised: 1,
      counted: 10,
      rate: 90,
    });
    // not_expected is left out of the count; late counts as attended.
    expect(trend[1]).toMatchObject({
      attended: 20,
      late: 2,
      authorised: 1,
      unauthorised: 1,
      counted: 22,
      rate: 90.9,
    });
  });

  it("returns no points without marks", () => {
    expect(buildAttendanceTrend([])).toEqual([]);
  });

  it("folds learner sex counts, unknown for unrecorded", () => {
    expect(sexBreakdown([
      { sex: "female", count: 12 },
      { sex: "male", count: 10 },
      { sex: null, count: 3 },
    ])).toEqual({ female: 12, male: 10, unknown: 3 });
  });

  it("parses the service query with flags from the query string", () => {
    const query = dashboardWithTenantQuerySchema.parse({
      tenant_id: "01a1cd40-1a19-7730-8207-f80ed27bad1d",
      institution_id: "01a29aed-32c6-7894-b461-0a320fd0265f",
      today: "2026-12-22",
      include_academics: "true",
      include_learners: "false",
    });
    expect(query).toMatchObject({
      include_academics: true,
      include_learners: false,
      include_attendance: false,
      trend_days: 14,
    });
  });

  it("accepts an all-empty dashboard", () => {
    expect(schoolDashboardSchema.parse({
      academics: null,
      learners: null,
      attendance: null,
      finance: null,
    })).toBeTruthy();
  });
});
