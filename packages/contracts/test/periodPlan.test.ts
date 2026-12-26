import { describe, expect, it } from "vitest";
import {
  breakDays,
  createAcademicYearRequestSchema,
  daysBetween,
  easterSunday,
  hasBreak,
  isoWeekday,
  planPeriods,
  suggestHolidays,
} from "../src";

const year = { starts_on: "2026-09-01", ends_on: "2027-07-31" };

describe("planPeriods", () => {
  it("leaves a vacation between terms that start on Monday and end on Friday", () => {
    const terms = planPeriods(year, 3, 3);
    expect(terms).toHaveLength(3);
    expect(terms[0]?.starts_on).toBe(year.starts_on);
    expect(terms[2]?.ends_on).toBe(year.ends_on);
    for (const [index, term] of terms.entries()) {
      const next = terms[index + 1];
      if (!next) continue;
      expect(isoWeekday(term.ends_on)).toBe(5);
      expect(isoWeekday(next.starts_on)).toBe(1);
      expect(breakDays(term, next)).toBeGreaterThanOrEqual(21);
      expect(breakDays(term, next)).toBeLessThanOrEqual(33);
    }
  });

  it("runs terms back to back only when no break is asked for", () => {
    const [first, second] = planPeriods(year, 2, 0);
    expect(breakDays(first!, second!)).toBe(0);
    expect(hasBreak(first!, second!)).toBe(false);
  });

  it("stays in order inside the year for every plan that fits", () => {
    for (let count = 1; count <= 12; count++) {
      for (let weeks = 0; weeks <= 12; weeks++) {
        const plan = planPeriods(year, count, weeks);
        for (const [index, period] of plan.entries()) {
          expect(period.starts_on <= period.ends_on).toBe(true);
          expect(period.starts_on >= year.starts_on && period.ends_on <= year.ends_on).toBe(true);
          if (index > 0) expect(period.starts_on > plan[index - 1]!.ends_on).toBe(true);
        }
      }
    }
  });

  it("gives no plan when the breaks leave no room to teach", () => {
    expect(planPeriods({ starts_on: "2026-09-01", ends_on: "2026-10-01" }, 3, 3)).toEqual([]);
  });

  it("does not call a weekend a break", () => {
    expect(hasBreak({ starts_on: "2026-09-01", ends_on: "2026-12-18" }, { starts_on: "2026-12-21", ends_on: "2027-04-01" })).toBe(false);
  });
});

describe("a new year's terms", () => {
  const id = "01a29aee-2c60-7a0c-8139-9f7ec1836e01";
  const parse = (periods: object[]) => createAcademicYearRequestSchema.safeParse({
    institution_id: id,
    name: "2026/27",
    ...year,
    periods,
  }).success;
  const term = {
    kind: "term",
    name: "Term 1",
    starts_on: "2026-09-01",
    ends_on: "2026-12-18",
  };

  it("must lie inside the year without overlapping", () => {
    expect(parse([
      term,
      {
        ...term,
        name: "Term 2",
        starts_on: "2027-01-11",
        ends_on: "2027-04-02",
      },
    ])).toBe(true);
    expect(parse([
      term,
      {
        ...term,
        name: "Term 2",
        starts_on: "2026-12-18",
        ends_on: "2027-04-02",
      },
    ])).toBe(false);
    expect(parse([
      { ...term, starts_on: "2026-08-31" },
    ])).toBe(false);
    expect(parse([])).toBe(true);
  });
});

describe("public holidays", () => {
  it("knows Easter", () => {
    expect([2025, 2026, 2027, 2028].map(easterSunday)).toEqual([
      "2025-04-20",
      "2026-04-05",
      "2027-03-28",
      "2028-04-16",
    ]);
  });

  it("matches the days Ghana announced for 2026", () => {
    const dates = Object.fromEntries(suggestHolidays("GH", "2026-01-01", "2026-12-31").map(item => [item.key, item.date]));
    expect(dates).toMatchObject({
      constitution: "2026-01-09",
      republic: "2026-07-03",
      farmers: "2026-12-04",
      christmas: "2026-12-25",
      boxing: "2026-12-28",
      eidFitr: null,
    });
  });

  it("only suggests days inside the year, and nothing for other countries", () => {
    const days = suggestHolidays("GH", year.starts_on, year.ends_on).flatMap(item => item.date ?? []);
    expect(days.every(day => daysBetween(year.starts_on, day) >= 0 && daysBetween(day, year.ends_on) >= 0)).toBe(true);
    expect(suggestHolidays("FR", year.starts_on, year.ends_on)).toEqual([]);
  });
});
