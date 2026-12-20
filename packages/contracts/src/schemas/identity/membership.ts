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
]);

export type MembershipRole = z.infer<typeof membershipRoleSchema>;

/** Roles that may change institution-wide settings such as SMTP. */
export const adminRoles = ["tenant_admin", "institution_admin"] as const satisfies readonly MembershipRole[];

export function isAdminRole(role: MembershipRole): boolean {
  return (adminRoles as readonly MembershipRole[]).includes(role);
}
