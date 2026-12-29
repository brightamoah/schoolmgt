import type { AttendanceStatus, RegisterSession, RegistersPerDay } from "./registers";

/** Marks that count as attending. */
export const ATTENDED_STATUSES: readonly AttendanceStatus[] = ["present", "late", "remote"];
/** Absences the school has accepted (illness, permission, exclusion). */
export const AUTHORISED_STATUSES: readonly AttendanceStatus[] = ["excused", "sick", "suspended"];
/** Marks that take the learner out of the count altogether. */
export const NOT_COUNTED_STATUSES: readonly AttendanceStatus[] = ["not_expected"];

/** Marks that may carry an absence or lateness reason. */
export const REASON_STATUSES: readonly AttendanceStatus[] = [
  "late",
  "absent",
  "excused",
  "sick",
  "suspended",
];

export type AttendanceCounts = Record<AttendanceStatus, number>;

export function emptyCounts(): AttendanceCounts {
  return {
    present: 0,
    late: 0,
    absent: 0,
    excused: 0,
    sick: 0,
    suspended: 0,
    remote: 0,
    not_expected: 0,
  };
}

export type AttendanceSummary = {
  counts: AttendanceCounts;
  /** Marks that count towards the rate (everything except `not_expected`). */
  counted: number;
  attended: number;
  authorised: number;
  unauthorised: number;
  /** Attendance rate in percent with one decimal, or `null` when nothing was counted. */
  rate: number | null;
};

/** Turns a list of marks into counts and an attendance rate. */
export function summariseMarks(statuses: Iterable<AttendanceStatus>): AttendanceSummary {
  const counts = emptyCounts();
  for (const status of statuses) counts[status]++;
  return summariseCounts(counts);
}

/** The attendance rate and sums of marks that are already counted. */
export function summariseCounts(counts: AttendanceCounts): AttendanceSummary {
  const attended = ATTENDED_STATUSES.reduce((sum, status) => sum + counts[status], 0);
  const authorised = AUTHORISED_STATUSES.reduce((sum, status) => sum + counts[status], 0);
  const unauthorised = counts.absent;
  const counted = attended + authorised + unauthorised;

  return {
    counts,
    counted,
    attended,
    authorised,
    unauthorised,
    rate: counted === 0
      ? null
      : Math.round((attended / counted) * 1000) / 10,
  };
}

/** The registers a school takes on one day. */
export function sessionsFor(registersPerDay: RegistersPerDay): RegisterSession[] {
  return registersPerDay === "twice"
    ? ["morning", "afternoon"]
    : ["daily"];
}

function parseIsoDate(date: string): Date {
  return new Date(`${date}T00:00:00Z`);
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round((parseIsoDate(to).getTime() - parseIsoDate(from).getTime()) / 86_400_000);
}

export function addDays(date: string, days: number): string {
  const value = parseIsoDate(date);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

/** Saturday or Sunday. */
export function isWeekend(date: string): boolean {
  const day = parseIsoDate(date).getUTCDay();
  return day === 0 || day === 6;
}

/**
 * Today's date (YYYY-MM-DD) in a school's time zone. Registers belong to the school's calendar day,
 * not the server's: at 00:30 in Accra it is already the next day there while UTC may disagree in
 * other zones. Falls back to UTC for an unknown zone.
 */
export function localDate(timeZone: string, now: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
  }
  catch {
    return now.toISOString().slice(0, 10);
  }
}

export type RegisterDateProblem = "future" | "outside_window";

/**
 * Whether a person may take or change the register for `date`. Nobody marks a day that has not
 * happened; teachers can go back `editWindowDays`, people who manage attendance any day of the year.
 */
export function registerDateProblem(
  date: string,
  today: string,
  editWindowDays: number,
  canManage: boolean,
): RegisterDateProblem | null {
  const age = daysBetween(date, today);
  if (age < 0) return "future";
  if (!canManage && age > editWindowDays) return "outside_window";
  return null;
}
