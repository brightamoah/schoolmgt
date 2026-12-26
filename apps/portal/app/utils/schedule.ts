import type { ActivityCategory, Institution, SlotKind } from "@athena/contracts";
import { addDays } from "@athena/contracts";

/** The colours of the schedule, in the order subjects take them. See `--tone-*` in main.css. */
const scheduleTones = [
  "blue",
  "orange",
  "aqua",
  "yellow",
  "magenta",
  "green",
  "violet",
  "red",
] as const;
type ToneStyle = { "--tone": string };

function toneStyle(tone: typeof scheduleTones[number]): ToneStyle {
  return { "--tone": `var(--tone-${tone})` };
}

/** The colour of a subject, for `bg-tone`, `text-tone` and the like. */
export function subjectTone(tone: number): ToneStyle {
  return toneStyle(scheduleTones[tone % scheduleTones.length] ?? "blue");
}

/** Colour and icon of each kind of activity; the label always accompanies them. */
export const activityCategoryUi: Record<ActivityCategory, { icon: string; style: ToneStyle }> = {
  holiday: {
    icon: "i-lucide-palmtree",
    style: toneStyle("green"),
  },
  exam: {
    icon: "i-lucide-file-pen-line",
    style: toneStyle("red"),
  },
  meeting: {
    icon: "i-lucide-messages-square",
    style: toneStyle("blue"),
  },
  sports: {
    icon: "i-lucide-trophy",
    style: toneStyle("orange"),
  },
  trip: {
    icon: "i-lucide-bus",
    style: toneStyle("aqua"),
  },
  club: {
    icon: "i-lucide-puzzle",
    style: toneStyle("violet"),
  },
  deadline: {
    icon: "i-lucide-alarm-clock",
    style: toneStyle("magenta"),
  },
  other: {
    icon: "i-lucide-calendar",
    style: { "--tone": "var(--ui-text-muted)" },
  },
};

/** Why a day has no lessons. */
export type DayClosure = "holiday" | "weekend" | "break";
export const dayClosureIcon: Record<DayClosure, string> = {
  holiday: activityCategoryUi.holiday.icon,
  weekend: "i-lucide-armchair",
  break: "i-lucide-luggage",
};

/** The country whose public holidays a school keeps. */
export function scheduleCountry(institution: Pick<Institution, "country_code" | "timezone">): string | null {
  return institution.country_code ?? (institution.timezone === "Africa/Accra"
    ? "GH"
    : null);
}

/** Colour of each part of the school day. */
export const slotKindStyle: Record<SlotKind, ToneStyle> = {
  lesson: toneStyle("blue"),
  break: toneStyle("yellow"),
  assembly: toneStyle("violet"),
};

/** The time of day at the school, as `13:40`. */
export function clockIn(timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone }).format(new Date());
}

/** Browsers and the server put different invisible spaces in times, which would not match on load. */
function plainSpaces(text: string): string {
  return text.replace(/\s/g, " ");
}

function clockFormat(locale: string): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", timeZone: "UTC" });
}

/** `13:40` in the reader's own style, such as `1:40 PM`. */
export function formatClock(time: string, locale: string): string {
  return plainSpaces(clockFormat(locale).format(new Date(`2000-01-01T${time}:00Z`)));
}

/** `8:00 – 8:40 AM`: the shortest clear form in the reader's language. */
export function formatClockRange(start: string, end: string, locale: string): string {
  return plainSpaces(clockFormat(locale)
    .formatRange(new Date(`2000-01-01T${start}:00Z`), new Date(`2000-01-01T${end}:00Z`)));
}

/** The name of an ISO weekday (1 = Monday). */
export function weekdayName(weekday: number, locale: string, style: "short" | "long" = "long"): string {
  // 1 January 2024 was a Monday.
  return new Intl.DateTimeFormat(locale, { weekday: style, timeZone: "UTC" })
    .format(new Date(`${addDays("2024-01-01", weekday - 1)}T00:00:00Z`));
}

/** `24 Dec`: a date inside a week or month that is already on screen. */
export function formatDayShort(isoDate: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" })
    .format(new Date(`${isoDate}T00:00:00Z`));
}

/** The first day of the month `offset` months away. */
export function monthStart(isoDate: string, offset = 0): string {
  const [year = 1970, month = 1] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + offset, 1)).toISOString().slice(0, 10);
}
