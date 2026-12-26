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
