/** Dates are day first in every language: English here is British, not American. */
export function dateLocale(locale: string): string {
  return locale.startsWith("en")
    ? "en-GB"
    : locale;
}

const NUMERIC: Intl.DateTimeFormatOptions = {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
};

/** The day a moment falls on for the reader, as `26/12/2026`. */
export function formatDate(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(dateLocale(locale), NUMERIC).format(new Date(iso));
}

/** A moment with its time, as `26/12/2026, 09:26:11`. */
export function formatDateTime(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(dateLocale(locale), {
    ...NUMERIC,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date(iso));
}

/** A calendar date (`2026-12-26`) as `26/12/2026`, without shifting it through time zones. */
export function formatDay(isoDate: string, locale: string): string {
  return new Intl.DateTimeFormat(dateLocale(locale), { ...NUMERIC, timeZone: "UTC" })
    .format(new Date(`${isoDate}T00:00:00Z`));
}

/** `26/12`: a date whose year is already on screen. */
export function formatDayShort(isoDate: string, locale: string): string {
  // Cut from the full date: Spanish drops the zeros (`4/3`) when it is asked for the day and month alone.
  return formatDay(isoDate, locale).slice(0, 5);
}
