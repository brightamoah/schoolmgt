import type { ApplicationStatus } from "@athena/contracts";

export const applicationStatusColor: Record<ApplicationStatus, "neutral" | "info" | "success" | "error" | "warning" | "primary"> = {
  submitted: "info",
  under_review: "primary",
  waitlisted: "warning",
  offered: "primary",
  accepted: "success",
  declined: "neutral",
  rejected: "error",
  withdrawn: "neutral",
  enrolled: "success",
};

export const applicationStatusIcon: Record<ApplicationStatus, string> = {
  submitted: "i-lucide-file-text",
  under_review: "i-lucide-search",
  waitlisted: "i-lucide-clock",
  offered: "i-lucide-mail-open",
  accepted: "i-lucide-circle-check",
  declined: "i-lucide-circle-x",
  rejected: "i-lucide-circle-x",
  withdrawn: "i-lucide-undo-2",
  enrolled: "i-lucide-graduation-cap",
};

export interface ApplicationTimelineEvent {
  id: string;
  to_status: ApplicationStatus;
  by_family: boolean;
  created_at: string;
  from_status?: ApplicationStatus | null;
  note?: string | null;
}
