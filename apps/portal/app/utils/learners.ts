import type { EnrolmentStatus, LearnerStatus } from "@athena/contracts";
import type { BadgeProps } from "@nuxt/ui";

type NameParts = {
  first_name: string;
  middle_name?: string | null;
  last_name: string;
  preferred_name?: string | null;
};

/** "Ama Serwaa Mensah": first, other names, surname, as on Ghanaian registers and most forms. */
export function learnerFullName(learner: NameParts): string {
  return [learner.first_name, learner.middle_name, learner.last_name].filter(Boolean).join(" ");
}

/** The name to call the learner by: the preferred name with the surname, else the full name. */
export function learnerDisplayName(learner: NameParts): string {
  return learner.preferred_name
    ? `${learner.preferred_name} ${learner.last_name}`
    : learnerFullName(learner);
}

export const learnerStatusColor: Record<LearnerStatus, BadgeProps["color"]> = {
  active: "success",
  suspended: "warning",
  graduated: "info",
  transferred: "neutral",
  withdrawn: "neutral",
  deceased: "neutral",
};

export const enrolmentStatusColor: Record<EnrolmentStatus, BadgeProps["color"]> = {
  active: "success",
  completed: "info",
  promoted: "info",
  repeated: "warning",
  moved: "neutral",
  transferred: "neutral",
  withdrawn: "neutral",
};

/** Whole years between a date of birth and today (or `on`). */
export function ageInYears(dateOfBirth: string, on: string = todayIsoDate()): number {
  const [by, bm, bd] = dateOfBirth.split("-").map(Number) as [number, number, number];
  const [ty, tm, td] = on.split("-").map(Number) as [number, number, number];
  return ty - by - (tm < bm || (tm === bm && td < bd)
    ? 1
    : 0);
}

/** `+233241234567` → `+233 24 123 4567`; other numbers are shown as stored. */
export function formatPhone(phone: string): string {
  const ghana = /^\+233(\d{2})(\d{3})(\d{4})$/.exec(phone);
  return ghana
    ? `+233 ${ghana[1]} ${ghana[2]} ${ghana[3]}`
    : phone;
}
