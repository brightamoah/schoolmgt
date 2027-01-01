import type { RequestStatus, StaffRequest } from "@athena/contracts";

export const requestStatusColor = {
  pending: "info",
  approved: "success",
  declined: "error",
  withdrawn: "neutral",
} as const satisfies Record<RequestStatus, string>;

/** Who a step is decided by, in words: a name, a translated built-in role, or the sender's manager. */
export function stepName(
  step: { approver: string; label: string | null; system_role: string | null },
  t: (key: string) => string,
): string {
  if (step.approver === "manager") return t("requests.approvers.manager");
  if (step.label) return step.label;
  return step.system_role
    ? t(`roles.${step.system_role}`)
    : t("requests.approvers.missing");
}

/** The step a request waits at. */
export function openStep(request: StaffRequest) {
  return request.status === "pending"
    ? request.steps.find(step => step.status === "open") ?? null
    : null;
}
