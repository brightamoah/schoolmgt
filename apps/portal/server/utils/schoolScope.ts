import type { Institution, Permission, SessionCheck } from "@athena/contracts";
import type { RequestEvent } from "nuxt/server";
import { createError } from "nuxt/server";

/**
 * Paths where access does not come from the member's schools: families are checked against the learner's own record,
 * and the public admissions pages belong to nobody signed in.
 */
const UNSCOPED_PATHS = ["/api/family/", "/api/admissions/"];

/** Whether access is decided by something else than the member's schools. */
export function isOutsideSchools(event: RequestEvent): boolean {
  return UNSCOPED_PATHS.some(path => event.url.pathname.startsWith(path));
}

/** What the services may show for this request; `null` means every school. Called once, by `01.session`. */
export function setRequestSchools(event: RequestEvent, check: Pick<SessionCheck, "institution_ids"> & Partial<Pick<SessionCheck, "school_permissions">>): void {
  event.context.schoolPermissions = check.school_permissions ?? null;
  event.context.schools = isOutsideSchools(event)
    ? null
    : check.institution_ids;
}

/**
 * The schools of this request. Somebody signed in whose schools were never worked out gets none, so a mistake
 * hides data instead of showing it.
 */
export function requestSchools(event: RequestEvent): string[] | null {
  if (event.context.schools !== undefined) return event.context.schools;
  return event.context.auditActor
    ? []
    : null;
}

/** What the signed-in person may do in the school this request is about, or in any school while that is not known. */
export function permissionsHere(event: RequestEvent, everywhere: Permission[]): Permission[] {
  const { schoolPermissions, schoolHere } = event.context;
  return schoolPermissions && schoolHere
    ? schoolPermissions[schoolHere] ?? []
    : everywhere;
}

/**
 * Leaves only the schools where this person holds one of these permissions. Like a module that is off, the services then
 * hide every other school's records, also a single one that is asked for by its ID.
 */
export function limitToPermission(event: RequestEvent, permissions: readonly Permission[]): void {
  const { schoolPermissions } = event.context;
  if (!schoolPermissions) return;
  const open = (requestSchools(event) ?? [])
    .filter(id => permissions.some(permission => schoolPermissions[id]?.includes(permission)));
  if (open.length === 0) {
    throw createError({
      status: 403,
      statusText: "FORBIDDEN",
      message: "You do not have access to this.",
    });
  }
  event.context.schools = open;
}

export function mayUseSchool(event: RequestEvent, institutionId: string): boolean {
  const schools = requestSchools(event);
  return schools === null || schools.includes(institutionId);
}

/** The schools of the tenant this person may work with. */
export async function listAllowedInstitutions(event: RequestEvent, tenantId: string): Promise<Institution[]> {
  const institutions = await listTenantInstitutions(event, tenantId);
  return institutions.filter(item => mayUseSchool(event, item.id));
}

/** Tenant administrators, and anybody who belongs to all the schools there are. */
export async function belongsToEverySchool(
  event: RequestEvent,
  tenantId: string,
  schools: string[] | null,
): Promise<boolean> {
  if (schools === null) return true;
  const institutions = await listTenantInstitutions(event, tenantId);
  return institutions.every(item => schools.includes(item.id));
}

export function hasEverySchool(event: RequestEvent, tenantId: string): Promise<boolean> {
  return belongsToEverySchool(event, tenantId, requestSchools(event));
}

/** For what all schools share: the organisation's name and logo, email, roles and the audit log. */
export async function requireEverySchool(event: RequestEvent, tenantId: string): Promise<void> {
  if (await hasEverySchool(event, tenantId)) return;
  throw createError({
    status: 403,
    statusText: "EVERY_SCHOOL_NEEDED",
    message: "This belongs to every school here. Ask a tenant administrator.",
  });
}
