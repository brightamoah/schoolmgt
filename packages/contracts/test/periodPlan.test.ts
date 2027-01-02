import { describe, expect, it } from "vitest";
import {
  addDays,
  breakLength,
  createAcademicYearRequestSchema,
  daysBetween,
  easterSunday,
  findRoomForPeriod,
  hasBreak,
  isoWeekday,
  planPeriods,
  startAfterBreak,
  suggestHolidays,
  updateAcademicYearRequestSchema,
} from "../src";

const year = { starts_on: "2026-09-01", ends_on: "2027-07-31" };

const term = (starts_on: string, ends_on: string) => ({ starts_on, ends_on });

describe("breaks between terms", () => {
  it("counts school days, so two weeks are two weeks", () => {
    expect(breakLength(term("2026-09-01", "2026-12-18"), term("2027-01-04", "2027-04-01"))).toBe(10);
    expect(breakLength(term("2026-09-01", "2026-12-16"), term("2026-12-21", "2027-04-01"))).toBe(2);
  });

  it("does not call a weekend a break", () => {
    expect(hasBreak(term("2026-09-01", "2026-12-18"), term("2026-12-21", "2027-04-01"))).toBe(false);
  });

  it("gives the same break back, whichever of the two people fill in", () => {
    for (let day = 0; day < 7; day++) {
      const endsOn = addDays("2026-12-14", day);
      for (let length = 0; length <= 45; length++) {
        const startsOn = startAfterBreak(endsOn, length);
        expect(isoWeekday(startsOn)).toBeLessThanOrEqual(5);
        expect(breakLength({ ends_on: endsOn }, { starts_on: startsOn })).toBe(length);
      }
    }
  });
});

describe("planPeriods", () => {
  it("gives every break its own length, from Friday to Monday", () => {
    const terms = planPeriods(year, 3, [15, 5]);
    expect(terms).toHaveLength(3);
    expect(terms[0]?.starts_on).toBe(year.starts_on);
    expect(terms[2]?.ends_on).toBe(year.ends_on);
    expect(breakLength(terms[0]!, terms[1]!)).toBe(15);
    expect(breakLength(terms[1]!, terms[2]!)).toBe(5);
    expect(terms.slice(0, 2).map(item => isoWeekday(item.ends_on))).toEqual([5, 5]);
    expect(terms.slice(1).map(item => isoWeekday(item.starts_on))).toEqual([1, 1]);
    const lengths = terms.map(item => daysBetween(item.starts_on, item.ends_on));
    expect(Math.max(...lengths) - Math.min(...lengths)).toBeLessThanOrEqual(8);
  });

  it("stays in order inside the year, with the breaks asked for, for every plan that fits", () => {
    for (let count = 1; count <= 12; count++) {
      for (let length = 0; length <= 60; length += 3) {
        const breaks = Array.from({ length: count - 1 }, (_, index) => length + index);
        const plan = planPeriods(year, count, breaks);
        for (const [index, period] of plan.entries()) {
          expect(period.starts_on <= period.ends_on).toBe(true);
          expect(period.starts_on >= year.starts_on && period.ends_on <= year.ends_on).toBe(true);
          if (index > 0) expect(breakLength(plan[index - 1]!, period)).toBe(breaks[index - 1]);
        }
      }
    }
  });

  it("gives no plan when the breaks leave no room to teach", () => {
    expect(planPeriods({ starts_on: "2026-09-01", ends_on: "2026-10-01" }, 3, [15, 15])).toEqual([]);
  });
});

describe("findRoomForPeriod", () => {
  const terms = planPeriods(year, 3, [15, 10]);

  it("puts a deleted term back between the others, with breaks around it", () => {
    const room = findRoomForPeriod(year, [terms[0]!, terms[2]!], 10)!;
    expect(breakLength(terms[0]!, room)).toBe(10);
    expect(breakLength(room, terms[2]!)).toBe(10);
  });

  it("uses the start or the end of the year when the first or last term is missing", () => {
    expect(findRoomForPeriod(year, terms.slice(1), 10)?.starts_on).toBe(year.starts_on);
    expect(findRoomForPeriod(year, terms.slice(0, 2), 10)?.ends_on).toBe(year.ends_on);
    expect(findRoomForPeriod(year, [], 10)).toEqual(year);
  });

  it("finds nothing in a full year", () => {
    expect(findRoomForPeriod(year, [year], 10)).toBeNull();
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

describe("editing a year", () => {
  const body = { name: "2026/27", ...year };

  it("leaves the terms alone when they are not sent", () => {
    expect(updateAcademicYearRequestSchema.parse(body).periods).toBeUndefined();
  });

  it("checks the terms that are sent", () => {
    const first = {
      kind: "term",
      name: "Term 1",
      ...term("2026-09-01", "2026-12-18"),
    };
    const check = (starts_on: string) => updateAcademicYearRequestSchema.safeParse({
      ...body,
      periods: [
        first,
        {
          ...first,
          name: "Term 2",
          starts_on,
          ends_on: "2027-04-02",
        },
      ],
    }).success;
    expect(check("2027-01-04")).toBe(true);
    expect(check("2026-12-18")).toBe(false);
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
