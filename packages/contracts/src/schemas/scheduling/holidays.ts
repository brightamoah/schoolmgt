import { z } from "zod";
import { addDays } from "../attendance/rules";
import { institutionScopeSchema, isoDateSchema, uuidV7Schema } from "../common";
import { isoWeekday } from "./rules";

export const publicHolidayKeySchema = z.enum([
  "newYear",
  "constitution",
  "independence",
  "goodFriday",
  "easterMonday",
  "mayDay",
  "republic",
  "founders",
  "farmers",
  "christmas",
  "boxing",
  "eidFitr",
  "shaqq",
  "eidAdha",
]);
export type PublicHolidayKey = z.infer<typeof publicHolidayKeySchema>;

/** `date` is null when it is only known once announced, such as the Eids. */
export type HolidaySuggestion = { key: PublicHolidayKey; date: string | null };

/** Easter Sunday in the Gregorian calendar (anonymous algorithm). */
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const e = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - d - (c % 4)) % 7;
  const m = Math.floor((a + 11 * d + 22 * e) / 451);
  const month = Math.floor((d + e - 7 * m + 114) / 31);
  const day = ((d + e - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Ghana observes most midweek holidays on the Friday and weekend ones on the Monday. */
function observed(date: string): string {
  const weekday = isoWeekday(date);
  if (weekday >= 2 && weekday <= 4) return addDays(date, 5 - weekday);
  return weekday > 5
    ? addDays(date, 8 - weekday)
    : date;
}

function ghana(year: number): HolidaySuggestion[] {
  const easter = easterSunday(year);
  const december = `${year}-12-01`;
  return [
    { key: "newYear", date: `${year}-01-01` },
    {
      key: "constitution",
      date: observed(`${year}-01-07`),
    },
    {
      key: "independence",
      date: observed(`${year}-03-06`),
    },
    {
      key: "goodFriday",
      date: addDays(easter, -2),
    },
    {
      key: "easterMonday",
      date: addDays(easter, 1),
    },
    {
      key: "mayDay",
      date: observed(`${year}-05-01`),
    },
    {
      key: "republic",
      date: observed(`${year}-07-01`),
    },
    {
      key: "founders",
      date: observed(`${year}-09-21`),
    },
    {
      key: "farmers",
      date: addDays(december, (12 - isoWeekday(december)) % 7),
    },
    { key: "christmas", date: `${year}-12-25` },
    {
      key: "boxing",
      date: isoWeekday(`${year}-12-26`) > 5
        ? observed(`${year}-12-26`)
        : `${year}-12-26`,
    },
  ];
}

const calendars: Record<string, { fixed: (year: number) => HolidaySuggestion[]; announced: PublicHolidayKey[] }> = {
  GH: {
    fixed: ghana,
    announced: ["eidFitr", "shaqq", "eidAdha"],
  },
};

/** The country whose holidays a school has. Many schools never filled in a country, but all have a time zone. */
export function schoolCountry(institution: { country_code: string | null; timezone: string }): string | null {
  return institution.country_code ?? (institution.timezone === "Africa/Accra"
    ? "GH"
    : null);
}

/**
 * Likely public holidays between two dates. They are put on a school's calendar by themselves, where the school
 * can move them: the government announces the real days each year. Empty for countries without a list.
 */
export function suggestHolidays(countryCode: string | null, from: string, to: string): HolidaySuggestion[] {
  const calendar = calendars[countryCode ?? ""];
  if (!calendar) return [];
  const result: HolidaySuggestion[] = [];
  for (let year = Number(from.slice(0, 4)); year <= Number(to.slice(0, 4)); year++) {
    result.push(...calendar.fixed(year).filter(item => item.date && item.date >= from && item.date <= to));
  }
  return [
    ...result.sort((a, b) => String(a.date).localeCompare(String(b.date))),
    ...calendar.announced.map(key => ({ key, date: null })),
  ];
}

const holidayFields = {
  holidays: z.array(z.object({
    title: z.string().trim().min(2).max(140),
    date: isoDateSchema,
  })).min(1).max(40),
};
export const addHolidaysRequestSchema = z.object({ institution_id: uuidV7Schema, ...holidayFields });
export const addHolidaysWithTenantRequestSchema = z.object({
  ...institutionScopeSchema.shape,
  ...holidayFields,
  actor_user_id: uuidV7Schema,
});
/** `added` leaves out holidays that were already on the calendar. */
export const addHolidaysResponseSchema = z.object({
  data: z.object({
    added: z.number().int().nonnegative(),
  }),
});
