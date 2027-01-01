import type { MembershipRole } from "./membership";
import { z } from "zod";
import { membershipRoleSchema } from "./membership";

/**
 * The permission catalogue: everything a role can allow. Mirrors the `identity.permission`
 * PostgreSQL enum. The map below holds the default permissions of the built-in roles; a tenant can
 * change them and add its own roles (`roles.ts`). Always check a person's *effective* permissions,
 * which the live session carries, never the defaults of their role.
 */
export const permissionSchema = z.enum([
  /** Institution profile, schools and campuses, email delivery. */
  "settings.manage",
  /** See the people directory and invitations. */
  "people.view",
  /** Invite people, change roles, disable access. */
  "people.manage",
  /** See the organogram. */
  "organisation.view",
  /** Change positions, who holds them and who they report to. */
  "organisation.manage",
  /** Create, edit and delete roles, and give them to people. */
  "roles.manage",
  /** See academic years, levels, programmes, subjects and classes. */
  "academics.view",
  /** Create and change the academic structure. */
  "academics.manage",
  /** Set the school day, timetables and activities; see timetables before they are published. */
  "schedule.manage",
  /** See learners, their guardians and class rosters (not health details). */
  "learners.view",
  /** Admit and edit learners, guardians, enrolments and houses; see health details. */
  "learners.manage",
  /** Take and change the registers of the classes you are assigned to. */
  "attendance.take",
  /** See every class's registers and attendance reports. */
  "attendance.view",
  /** Take or correct any register on any day of an open year; set register rules. */
  "attendance.manage",
  /** Create assessments and enter marks for the classes you are assigned to; write their report remarks. */
  "assessment.enter",
  /** See every class's assessments, results and report cards (published report cards only). */
  "assessment.view",
  /** Grading schemes and weights, any class's marks, publishing results and head-teacher remarks. */
  "assessment.manage",
  /** See applications for admission and the intakes they belong to. */
  "admissions.view",
  /** Open intakes, review and decide applications, and admit applicants as learners. */
  "admissions.manage",
  /** Write announcements to staff and families. */
  "announcements.manage",
  /** See fees, invoices, payments and balances. */
  "finance.view",
  /** Record payments against invoices. */
  "finance.collect",
  /** Set fees, issue and cancel invoices, give discounts and reverse payments. */
  "finance.manage",
  /** Set up the kinds of requests and who decides them, see every request, and decide when nobody else can. */
  "requests.manage",
  /** See and export the record of who changed what. */
  "audit.view",
]);

export type Permission = z.infer<typeof permissionSchema>;

const ALL: readonly Permission[] = permissionSchema.options;
const ACADEMIC_LEADS: readonly Permission[] = [
  "people.view",
  "organisation.view",
  "academics.view",
  "academics.manage",
  "schedule.manage",
  "learners.view",
  "learners.manage",
  "attendance.take",
  "attendance.view",
  "attendance.manage",
  "assessment.enter",
  "assessment.view",
  "assessment.manage",
  "admissions.view",
  "admissions.manage",
  "announcements.manage",
  "finance.view",
];
const STAFF: readonly Permission[] = ["organisation.view", "academics.view"];
/** Staff who work with learners day to day: they see learner records and rosters. */
const LEARNER_STAFF: readonly Permission[] = [...STAFF, "learners.view"];
/** Class teachers: learner records plus the registers and marks of their own classes. */
const TEACHING_STAFF: readonly Permission[] = [...LEARNER_STAFF, "attendance.take", "assessment.enter"];
/** Pastoral and boarding staff follow up absences across the school. */
const PASTORAL_STAFF: readonly Permission[] = [...LEARNER_STAFF, "attendance.view"];

/** Bursary staff run fees end to end. */
const FINANCE_STAFF: readonly Permission[] = [
  ...LEARNER_STAFF,
  "finance.view",
  "finance.collect",
  "finance.manage",
];

const rolePermissions: Record<MembershipRole, readonly Permission[]> = {
  tenant_admin: ALL,
  institution_admin: ALL,
  principal: ALL.filter(permission => permission === "organisation.manage" || permission === "requests.manage" || ACADEMIC_LEADS.includes(permission)),
  registrar: ACADEMIC_LEADS,
  admissions_officer: [
    "organisation.view",
    "academics.view",
    "learners.view",
    "learners.manage",
    "admissions.view",
    "admissions.manage",
  ],
  teacher: TEACHING_STAFF,
  teaching_assistant: TEACHING_STAFF,
  finance_officer: FINANCE_STAFF,
  bursar: FINANCE_STAFF,
  hr_officer: [
    "people.view",
    "organisation.view",
    "organisation.manage",
    "academics.view",
  ],
  payroll_officer: STAFF,
  librarian: STAFF,
  transport_manager: LEARNER_STAFF,
  hostel_warden: PASTORAL_STAFF,
  nurse: LEARNER_STAFF,
  /** Counsellors follow learners' progress as well as their attendance. */
  counselor: [...PASTORAL_STAFF, "assessment.view"],
  auditor: [
    "people.view",
    "organisation.view",
    "academics.view",
    "learners.view",
    "attendance.view",
    "assessment.view",
    "admissions.view",
    "finance.view",
    "audit.view",
  ],
  /** Access comes only from the custom roles the person holds. */
  staff: [],
  guardian: [],
  learner: [],
  integration: [],
};

/** The default permissions of a built-in role, before any change the tenant made. */
export function defaultPermissionsForRole(role: MembershipRole): readonly Permission[] {
  return rolePermissions[role];
}

export function hasPermission(granted: readonly Permission[], permission: Permission): boolean {
  return granted.includes(permission);
}

/** With any of these somebody has something to open or do without internet. Families have none, and may too. */
export const OFFLINE_PERMISSIONS = [
  "attendance.take",
  "attendance.view",
  "attendance.manage",
  "assessment.enter",
  "assessment.view",
  "assessment.manage",
  "academics.view",
  "learners.view",
  "finance.view",
  "finance.collect",
  "announcements.manage",
] as const satisfies Permission[];

/** Whether somebody may keep data on a device: staff with work that opens there, and families. */
export function mayWorkOffline({ role, permissions }: { role: string; permissions: readonly Permission[] }): boolean {
  return role === "guardian" || role === "learner"
    || OFFLINE_PERMISSIONS.some(permission => hasPermission(permissions, permission));
}

/** True when `granted` includes every permission in `required`. */
export function coversPermissions(granted: readonly Permission[], required: readonly Permission[]): boolean {
  return required.every(permission => granted.includes(permission));
}

/** What each permission needs to be useful: managing something always includes seeing it. */
const permissionNeeds: Partial<Record<Permission, readonly Permission[]>> = {
  "people.manage": ["people.view"],
  "organisation.manage": ["organisation.view"],
  "roles.manage": ["people.view"],
  "requests.manage": ["organisation.view"],
  "academics.manage": ["academics.view"],
  "schedule.manage": ["academics.view"],
  "learners.view": ["academics.view"],
  "learners.manage": ["learners.view"],
  "attendance.take": ["learners.view"],
  "attendance.view": ["learners.view"],
  "attendance.manage": ["attendance.view"],
  "assessment.enter": ["learners.view"],
  "assessment.view": ["learners.view"],
  "assessment.manage": ["assessment.view"],
  "admissions.view": ["academics.view"],
  "admissions.manage": ["admissions.view"],
  "finance.view": ["learners.view"],
  "finance.collect": ["finance.view"],
  "finance.manage": ["finance.view"],
};

/** Adds everything the chosen permissions need, in catalogue order. */
export function withNeededPermissions(chosen: readonly Permission[]): Permission[] {
  const result = new Set<Permission>();
  const visit = (permission: Permission) => {
    if (result.has(permission)) return;
    result.add(permission);
    permissionNeeds[permission]?.forEach(visit);
  };
  chosen.forEach(visit);
  return ALL.filter(permission => result.has(permission));
}

/** Removes a permission and everything that needs it. */
export function withoutPermission(chosen: readonly Permission[], removed: Permission): Permission[] {
  return chosen.filter(permission => !withNeededPermissions([permission]).includes(removed));
}

type RoleDefinition = { system_role: MembershipRole | null; permissions: readonly Permission[] };

/** A built-in role's permissions in one tenant. The tenant admin always holds all of them. */
export function permissionsForRole(
  role: MembershipRole,
  override?: readonly Permission[] | null,
): readonly Permission[] {
  if (role === "tenant_admin") return ALL;
  return override ?? rolePermissions[role];
}

/**
 * What a member may do: their built-in role (as the tenant has changed it) plus every custom role
 * they hold. Guardians, learners and integrations never gain staff permissions, whatever is stored.
 */
export function effectivePermissions(
  role: MembershipRole,
  overrides: readonly RoleDefinition[],
  customRoles: readonly { permissions: readonly Permission[] }[],
): Permission[] {
  if (!isStaffRole(role)) return [];
  const override = overrides.find(item => item.system_role === role);
  const granted = new Set<Permission>(permissionsForRole(role, override?.permissions));
  for (const custom of customRoles) {
    for (const permission of custom.permissions) granted.add(permission);
  }
  return ALL.filter(permission => granted.has(permission));
}

/** Roles that work for the institution (can teach, be assigned to classes, see staff pages). */
export const staffRoles = membershipRoleSchema.options.filter(
  role => role !== "guardian" && role !== "learner" && role !== "integration",
) as readonly MembershipRole[];

export function isStaffRole(role: MembershipRole): boolean {
  return staffRoles.includes(role);
}

/** Roles an admin can give through an invitation or a role change. */
export const assignableRoleSchema = membershipRoleSchema.exclude(["integration"]);

export type AssignableRole = z.infer<typeof assignableRoleSchema>;

export type RoleActor = { role: MembershipRole; permissions: readonly Permission[] };

/**
 * Whether the actor may move someone between built-in roles. Needs `people.manage`; only a tenant
 * admin touches the tenant admin role; and nobody hands out (or takes away) more than they hold.
 */
export function canAssignRole(
  actor: RoleActor,
  from: { role: MembershipRole; permissions: readonly Permission[] } | null,
  to: { role: MembershipRole; permissions: readonly Permission[] },
): boolean {
  if (!hasPermission(actor.permissions, "people.manage")) return false;
  if (to.role === "integration") return false;
  if (to.role === "tenant_admin" || from?.role === "tenant_admin") return actor.role === "tenant_admin";
  return coversPermissions(actor.permissions, to.permissions)
    && coversPermissions(actor.permissions, from?.permissions ?? []);
}

/** Permissions that can change other people's access, the school itself or its money. */
const MANAGER_PERMISSIONS: readonly Permission[] = [
  "settings.manage",
  "people.manage",
  "roles.manage",
  "finance.manage",
];

/** Whether a school's rule asks this person to use two-step sign-in. Families are never asked. */
export function twoFactorRequired(
  policy: "optional" | "managers" | "staff",
  person: RoleActor,
): boolean {
  if (policy === "optional" || !isStaffRole(person.role)) return false;
  return policy === "staff" || MANAGER_PERMISSIONS.some(permission => person.permissions.includes(permission));
}
