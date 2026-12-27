import type { AbsenceReason, AbsenceRequestStatus, AttendanceStatus } from "@athena/contracts";

type StatusColor = "success" | "warning" | "error" | "info" | "neutral" | "primary";

/**
 * Icon and semantic colour of each mark, shared by the register, reports and learner pages.
 * `text` is spelled out so Tailwind sees the full class names.
 */
export const attendanceStatusUi: Record<AttendanceStatus, { icon: string; color: StatusColor; text: string }> = {
  present: { icon: "i-lucide-check", color: "success", text: "text-success" },
  late: { icon: "i-lucide-clock-alert", color: "warning", text: "text-warning" },
  absent: { icon: "i-lucide-x", color: "error", text: "text-error" },
  excused: { icon: "i-lucide-file-check", color: "info", text: "text-info" },
  sick: { icon: "i-lucide-thermometer", color: "info", text: "text-info" },
  suspended: { icon: "i-lucide-ban", color: "neutral", text: "text-muted" },
  remote: { icon: "i-lucide-monitor-smartphone", color: "primary", text: "text-primary" },
  not_expected: { icon: "i-lucide-minus", color: "neutral", text: "text-muted" },
};

/** The mark an approved absence fills in. */
export function statusForAbsence(reason: AbsenceReason): AttendanceStatus {
  return reason === "illness"
    ? "sick"
    : "excused";
}

export const absenceStatusColor: Record<AbsenceRequestStatus, StatusColor> = {
  pending: "warning",
  approved: "success",
  declined: "error",
  withdrawn: "neutral",
};

/** `26/12/2026`, or both ends of a longer absence. */
export function absenceDays(absence: { starts_on: string; ends_on: string }, locale: string): string {
  return absence.starts_on === absence.ends_on
    ? formatDay(absence.starts_on, locale)
    : `${formatDay(absence.starts_on, locale)} – ${formatDay(absence.ends_on, locale)}`;
}

/** One tap each on the register; the rest sit behind "More". */
export const QUICK_STATUSES: readonly AttendanceStatus[] = ["present", "late", "absent", "excused"];
export const MORE_STATUSES: readonly AttendanceStatus[] = [
  "sick",
  "suspended",
  "remote",
  "not_expected",
];
