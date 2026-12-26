import { z } from "zod";

/** Mirrors the `identity.membership_role` PostgreSQL enum. */
export const membershipRoleSchema = z.enum([
  "tenant_admin",
  "institution_admin",
  "principal",
  "registrar",
  "admissions_officer",
  "teacher",
  "teaching_assistant",
  "finance_officer",
  "bursar",
  "hr_officer",
  "payroll_officer",
  "librarian",
  "transport_manager",
  "hostel_warden",
  "nurse",
  "counselor",
  "guardian",
  "learner",
  "auditor",
  "integration",
  /** Staff without a built-in job role; access comes from custom roles. */
  "staff",
]);

export type MembershipRole = z.infer<typeof membershipRoleSchema>;
