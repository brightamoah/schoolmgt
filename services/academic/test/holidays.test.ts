import type { Activity } from "@athena/contracts";
import { appLocaleSchema, publicHolidayKeySchema, schoolCountry } from "@athena/contracts";
import { describe, expect, it } from "vitest";
import { holidayYearsIn, missingHolidays } from "../src/utils/holidays";
import { HOLIDAY_NAMES } from "../src/utils/holidayWords";

function holiday(title: string, date: string, extra: Partial<Activity> = {}): Activity {
  return {
    id: "0190f2b4-7c1a-7d3e-8f00-000000000001",
    title,
    description: null,
    category: "holiday",
    audience: "everyone",
    starts_on: date,
    ends_on: date,
    starts_at: null,
    ends_at: null,
    location: null,
    class_group_id: null,
    class_name: null,
    repeat_until: null,
    ...extra,
  };
}
const dates = (existing: Activity[]) => missingHolidays("GH", "en", 2027, existing).map(item => item.date);

describe("public holidays on a new calendar", () => {
  it("has the known ones, New Year's Day included", () => {
    const added = missingHolidays("GH", "en", 2027, []);
    expect(added[0]).toEqual({ title: "New Year's Day", date: "2027-01-01" });
    expect(added.map(item => item.title)).toContain("Easter Monday");
    expect(added.map(item => item.title)).not.toContain("Eid al-Fitr");
  });

  it("is written in the school's language", () => {
    expect(missingHolidays("GH", "fr", 2027, [])[0]?.title).toBe("Jour de l'An");
  });

  it("leaves out days that are closed already, and holidays the school has on another day", () => {
    expect(dates([
      holiday("Long weekend", "2026-12-31", { ends_on: "2027-01-03" }),
    ])).not.toContain("2027-01-01");
    const farmers = missingHolidays("GH", "en", 2027, []).find(item => item.title === "Farmers' Day")!;
    expect(dates([
      holiday("farmers' day", "2027-11-05"),
    ])).not.toContain(farmers.date);
  });

  it("does not count a holiday of one class or another kind of activity", () => {
    expect(dates([
      holiday("Trip", "2027-01-01", { category: "trip" }),
    ])).toContain("2027-01-01");
    expect(dates([
      holiday("Rest", "2027-01-01", { class_group_id: "0190f2b4-7c1a-7d3e-8f00-000000000002" }),
    ])).toContain("2027-01-01");
  });

  it("adds nothing for a country without a list", () => {
    expect(missingHolidays("FR", "fr", 2027, [])).toEqual([]);
    expect(schoolCountry({ country_code: null, timezone: "Africa/Accra" })).toBe("GH");
    expect(schoolCountry({ country_code: null, timezone: "UTC" })).toBeNull();
  });

  it("only fills the years people work in", () => {
    expect(holidayYearsIn({ from: "2026-12-28", to: "2027-01-03" }, 2027)).toEqual([2026, 2027]);
    expect(holidayYearsIn({ from: "1990-01-01", to: "1990-02-01" }, 2027)).toEqual([]);
    expect(holidayYearsIn({ from: "2050-01-01", to: "2050-02-01" }, 2027)).toEqual([]);
  });

  it("has a name for every holiday in every language", () => {
    for (const locale of appLocaleSchema.options) {
      expect(Object.keys(HOLIDAY_NAMES[locale]).sort()).toEqual([...publicHolidayKeySchema.options].sort());
    }
  });
});
