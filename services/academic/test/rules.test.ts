import { describe, expect, it } from "vitest";
import {
  comparePeriods,
  isAllowedStatusChange,
  isExactIdSet,
  periodPlacementProblem,
  periodsOutsideYear,
} from "../src/utils/calendarRules";
import { inUseBy, isForeignKeyViolation, isUniqueViolation } from "../src/utils/errors";

const year = { startsOn: "2026-09-01", endsOn: "2027-07-31" };

describe("isAllowedStatusChange", () => {
  it("allows planned → active and active → closed only", () => {
    expect(isAllowedStatusChange("planned", "active")).toBe(true);
    expect(isAllowedStatusChange("active", "closed")).toBe(true);
    expect(isAllowedStatusChange("planned", "closed")).toBe(false);
    expect(isAllowedStatusChange("active", "active")).toBe(false);
    expect(isAllowedStatusChange("closed", "active")).toBe(false);
    expect(isAllowedStatusChange("closed", "closed")).toBe(false);
  });
});

describe("periodPlacementProblem", () => {
  const others = [
    { startsOn: "2026-09-01", endsOn: "2026-12-18" },
    { startsOn: "2027-01-05", endsOn: "2027-03-31" },
  ];

  it("accepts a period in a free slot", () => {
    expect(periodPlacementProblem(year, others, { startsOn: "2027-04-14", endsOn: "2027-07-31" })).toBeNull();
  });

  it("rejects a period outside the year", () => {
    expect(periodPlacementProblem(year, others, { startsOn: "2027-04-14", endsOn: "2027-08-01" })).toEqual({ code: "PERIOD_OUTSIDE_YEAR" });
    expect(periodPlacementProblem(year, [], { startsOn: "2026-08-31", endsOn: "2026-10-01" })).toEqual({ code: "PERIOD_OUTSIDE_YEAR" });
  });

  it("rejects an overlap, including a shared boundary day", () => {
    expect(periodPlacementProblem(year, others, { startsOn: "2026-12-18", endsOn: "2027-01-04" })).toEqual({
      code: "PERIOD_OVERLAP",
      other: others[0],
    });
    expect(periodPlacementProblem(year, others, { startsOn: "2026-12-19", endsOn: "2027-01-04" })).toBeNull();
  });
});

describe("periodsOutsideYear", () => {
  it("names the periods that no longer fit", () => {
    expect(periodsOutsideYear(year, [year])).toEqual([]);
    expect(periodsOutsideYear({ startsOn: "2026-09-02", endsOn: "2027-07-31" }, [year])).toEqual([year]);
  });
});

describe("comparePeriods", () => {
  const period = (id: string, endsOn = "2026-12-18") => ({
    id,
    kind: "term" as const,
    name: `Term ${id}`,
    startsOn: "2026-09-01",
    endsOn,
  });
  const { id: _, ...added } = period("new");

  it("finds what was removed and what changed", () => {
    const saved = [
      period("1"),
      period("2"),
      period("3"),
    ];
    const result = comparePeriods(saved, [
      period("1"),
      period("3", "2026-12-11"),
      added,
    ], ["2"]);
    expect(result.removed).toEqual([saved[1]]);
    expect(result.changed).toEqual([saved[2]]);
    expect(result.unknown).toEqual([]);
    expect(result.missing).toEqual([]);
  });

  it("notices terms somebody else added or deleted", () => {
    const result = comparePeriods([
      period("1"),
      period("2"),
    ], [
      period("1"),
      period("9"),
    ], []);
    expect(result.unknown.map(item => item.id)).toEqual(["2"]);
    expect(result.missing).toEqual(["9"]);
  });
});

describe("isExactIdSet", () => {
  it("requires the same ids, each exactly once", () => {
    expect(isExactIdSet(["b", "a", "c"], ["a", "b", "c"])).toBe(true);
    expect(isExactIdSet(["a", "b"], ["a", "b", "c"])).toBe(false);
    expect(isExactIdSet(["a", "a", "b"], ["a", "b", "c"])).toBe(false);
    expect(isExactIdSet(["a", "b", "d"], ["a", "b", "c"])).toBe(false);
  });
});

describe("postgres error detection", () => {
  it("finds the SQLSTATE directly or inside a wrapped cause", () => {
    expect(isUniqueViolation({ code: "23505" })).toBe(true);
    expect(isUniqueViolation(Object.assign(new Error("Failed query"), {
      cause: { code: "23505" },
    }))).toBe(true);
    expect(isUniqueViolation({
      cause: {
        cause: { code: "23505" },
      },
    })).toBe(true);
    expect(isUniqueViolation({ code: "23503" })).toBe(false);
    expect(isUniqueViolation(new Error("boom"))).toBe(false);
    expect(isUniqueViolation(null)).toBe(false);
    expect(isForeignKeyViolation({
      cause: { code: "23503" },
    })).toBe(true);
    // PostgreSQL 18 uses its own code for `on delete restrict`.
    expect(isForeignKeyViolation({
      cause: { code: "23001" },
    })).toBe(true);
  });

  it("does not treat Node error codes as SQLSTATE", () => {
    expect(isUniqueViolation({
      code: "ECONNRESET",
      cause: { code: "23505" },
    })).toBe(true);
    expect(isUniqueViolation({ code: "ECONNRESET" })).toBe(false);
  });
});

describe("inUseBy", () => {
  it("says which kind of record blocks a delete", () => {
    expect(inUseBy({
      cause: { code: "23001", table_name: "fee_structures" },
    })).toBe("fees");
    expect(inUseBy({ code: "23503" })).toBe("other");
  });
});
