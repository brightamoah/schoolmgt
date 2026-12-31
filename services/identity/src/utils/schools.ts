import type { MembershipRole } from "@athena/contracts";
import type { DatabaseTransaction } from "@athena/database";
import { HTTPError } from "nitro";
import { listSchoolIds } from "../queries/identity/schools";

/** The schools somebody may work with; `null` means every school of the tenant. */
export type SchoolScope = readonly string[] | null;

/** Tenant administrators run every school. Everybody else has the schools on their membership. */
export function schoolScopeOf(membership: { role: MembershipRole; institutionIds: string[] }): SchoolScope {
  return membership.role === "tenant_admin"
    ? null
    : membership.institutionIds;
}

export function coversSchools(scope: SchoolScope, ids: readonly string[]): boolean {
  return scope === null || ids.every(id => scope.includes(id));
}

export function schoolNotAllowed() {
  return new HTTPError({
    status: 403,
    statusText: "SCHOOL_NOT_ALLOWED",
    message: "This also concerns a school you do not belong to. Ask a tenant administrator.",
  });
}

const MOST_NAMED = 3;

/**
 * What an invitation asks somebody to join: the schools chosen for them. The organisation's name stands for all of
 * its schools, for a tenant administrator (who has no list) and for more schools than fit in a heading.
 */
export function joinedNames(
  institutionIds: readonly string[],
  { schools, tenantName }: { schools: readonly { id: string; name: string }[]; tenantName: string },
): string[] {
  const names = schools.filter(school => institutionIds.includes(school.id)).map(school => school.name);
  const everySchool = schools.length > 1 && names.length === schools.length;
  return names.length === 0 || names.length > MOST_NAMED || everySchool
    ? [tenantName]
    : names;
}

/** Refuses a change to somebody who also belongs to a school the actor does not have. */
export function requireSchools(scope: SchoolScope, ids: readonly string[]): void {
  if (!coversSchools(scope, ids)) throw schoolNotAllowed();
}

export type SchoolChoice
  = | { ok: true; institutionIds: string[] }
    | { ok: false; code: "SCHOOL_NOT_ALLOWED" | "SCHOOL_REQUIRED" };

/**
 * The schools a person gets. People keep the schools the actor cannot see, so an administrator of one school
 * never takes somebody out of another. A tenant with one school needs no choice.
 */
export function chooseSchools(input: {
  scope: SchoolScope;
  /** Every school of the tenant. */
  all: readonly string[];
  requested: readonly string[];
  /** What the person has now. */
  current?: readonly string[];
}): SchoolChoice {
  const { scope, all, requested, current = [] } = input;
  const reachable = scope === null
    ? all
    : all.filter(id => scope.includes(id));
  const kept = current.filter(id => all.includes(id) && !reachable.includes(id));
  const added = [
    ...new Set(requested),
  ].filter(id => !kept.includes(id));

  if (added.some(id => !reachable.includes(id))) return { ok: false, code: "SCHOOL_NOT_ALLOWED" };
  const institutionIds = [
    ...kept,
    ...added,
  ];
  if (institutionIds.length > 0 || all.length === 0) return { ok: true, institutionIds };
  return all.length === 1 && reachable.length === 1
    ? {
        ok: true,
        institutionIds: [...reachable],
      }
    : { ok: false, code: "SCHOOL_REQUIRED" };
}

export async function resolveSchools(
  tx: DatabaseTransaction,
  tenantId: string,
  input: Omit<Parameters<typeof chooseSchools>[0], "all">,
): Promise<string[]> {
  const choice = chooseSchools({ ...input, all: await listSchoolIds(tx, tenantId) });
  if (choice.ok) return choice.institutionIds;
  if (choice.code === "SCHOOL_NOT_ALLOWED") throw schoolNotAllowed();
  throw new HTTPError({
    status: 409,
    statusText: "SCHOOL_REQUIRED",
    message: "Choose at least one school for this person.",
  });
}
