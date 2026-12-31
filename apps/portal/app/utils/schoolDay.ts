const LAST_MINUTE = 23 * 60 + 59;

export function toMinutes(time: string): number {
  const [hours = 0, minutes = 0] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

export function toClock(minutes: number): string {
  const safe = Math.min(Math.max(minutes, 0), LAST_MINUTE);
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

type Times = { starts_at: string; ends_at: string };
export type TimesChange = { starts_at: string } | { ends_at: string } | { minutes: number };

/** How long a part of the day lasts; null while a time is missing or the end is not after the start. */
export function minutesOf({ starts_at, ends_at }: Times): number | null {
  if (!starts_at || !ends_at) return null;
  const minutes = toMinutes(ends_at) - toMinutes(starts_at);
  return minutes > 0
    ? minutes
    : null;
}

/**
 * The times of the whole day after one part changes. A new start keeps the length, a new length moves the end, and
 * everything later moves along, so breaks and gaps stay as they were and nothing overlaps. Parts before it stay.
 * When the rest would no longer fit in the day, only the changed part changes.
 */
export function changeTimes(day: readonly Times[], index: number, change: TimesChange): Times[] {
  const before = day[index]!;
  const length = minutesOf(before);
  const next: Times = { ...before };
  if ("minutes" in change) {
    if (before.starts_at) next.ends_at = toClock(toMinutes(before.starts_at) + change.minutes);
  }
  else {
    Object.assign(next, change);
    if ("starts_at" in change && change.starts_at && length !== null) {
      next.ends_at = toClock(toMinutes(change.starts_at) + length);
    }
  }
  const result = day.map((item, place) => place === index
    ? next
    : { starts_at: item.starts_at, ends_at: item.ends_at });
  if (length === null || minutesOf(next) === null) return result;

  const moved = toMinutes(next.ends_at) - toMinutes(before.ends_at);
  const start = toMinutes(before.starts_at);
  const later = day
    .map((item, place) => ({
      place,
      start: toMinutes(item.starts_at),
      length: minutesOf(item),
    }))
    .filter(item => item.place !== index && item.length !== null && (item.start > start || (item.start === start && item.place > index)))
    .sort((a, b) => a.start - b.start || a.place - b.place);

  let free = toMinutes(next.ends_at);
  const shifted = later.map((item) => {
    const from = Math.max(item.start + moved, free);
    free = from + item.length!;
    return { place: item.place, from, to: free };
  });
  if (free > LAST_MINUTE) return result;
  for (const { place, from, to } of shifted) {
    result[place] = {
      starts_at: toClock(from),
      ends_at: toClock(to),
    };
  }
  return result;
}
