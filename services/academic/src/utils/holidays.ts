import type { Activity, AppLocale } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import type { FamilyActivityScope } from "../queries/scheduling/activities";
import { activityOccurrences, isSchoolHoliday, schoolCountry, suggestHolidays } from "@athena/contracts";
import { insertHolidays, listActivities } from "../queries/scheduling/activities";
import { claimHolidayYears, listHolidayYears } from "../queries/scheduling/holidays";
import { findHolidaySchool } from "../queries/tenant/institutions";
import { toActivity } from "./activities";
import { HOLIDAY_NAMES } from "./holidayWords";

type Range = { from: string; to: string };

/** Last year to the year after next: the years somebody works in, not every year a date picker reaches. */
export function holidayYearsIn(range: Range, thisYear: number): number[] {
  const first = Math.max(Number(range.from.slice(0, 4)), thisYear - 1);
  const last = Math.min(Number(range.to.slice(0, 4)), thisYear + 2);
  return Array.from({
    length: Math.max(0, last - first + 1),
  }, (_, index) => first + index);
}

/**
 * Public holidays with a known date that the calendar does not have yet. One the school already wrote down
 * counts, also on another day: the government moves some of them.
 */
export function missingHolidays(
  country: string | null,
  locale: AppLocale,
  year: number,
  existing: Activity[],
): { title: string; date: string }[] {
  const range = { from: `${year}-01-01`, to: `${year}-12-31` };
  const holidays = activityOccurrences(existing.filter(isSchoolHoliday), range.from, range.to);
  const titles = new Set(holidays.map(item => item.activity.title.trim().toLowerCase()));
  return suggestHolidays(country, range.from, range.to).flatMap(({ key, date }) => {
    if (!date) return [];
    const known = holidays.some(item => item.starts_on <= date && item.ends_on >= date)
      || Object.values(HOLIDAY_NAMES).some(names => titles.has(names[key].toLowerCase()));
    return known
      ? []
      : [
          { title: HOLIDAY_NAMES[locale][key], date },
        ];
  });
}

/** Puts a year's public holidays on the calendar the first time somebody looks at that year. */
async function addKnownHolidays(db: DbClient, tenantId: string, institutionId: string, range: Range) {
  const years = holidayYearsIn(range, new Date().getUTCFullYear());
  if (years.length === 0) return;
  const done = new Set(await listHolidayYears(db, tenantId, institutionId, years));
  const open = years.filter(year => !done.has(year));
  if (open.length === 0) return;

  const school = await findHolidaySchool(db, tenantId, institutionId);
  const country = school && schoolCountry({ country_code: school.countryCode, timezone: school.timezone });
  // Not claimed: the school may still get a country, or the country a list.
  if (!school || suggestHolidays(country, `${open[0]}-01-01`, `${open[0]}-12-31`).length === 0) return;

  for (const year of await claimHolidayYears(db, tenantId, institutionId, open)) {
    const existing = await listActivities(db, tenantId, institutionId, { from: `${year}-01-01`, to: `${year}-12-31` });
    await insertHolidays(db, missingHolidays(country, school.locale, year, existing.map(toActivity)).map(({ title, date }) => ({
      tenantId,
      institutionId,
      title,
      category: "holiday" as const,
      audience: "everyone" as const,
      startsOn: date,
      endsOn: date,
    })));
  }
}

/** Everything on a school's calendar between two dates, public holidays included. Read the calendar with this. */
export async function loadActivities(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  range: Range,
  family?: FamilyActivityScope,
): Promise<Activity[]> {
  await addKnownHolidays(db, tenantId, institutionId, range);
  return (await listActivities(db, tenantId, institutionId, range, family)).map(toActivity);
}
