import type { SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { pgPolicy } from "drizzle-orm/pg-core";

/**
 * Row-level security for tenant-scoped tables.
 *
 * - `app.tenant_id` (set by `withTenant`) exposes the rows of one tenant.
 * - `app.user_id` (set by `setUserContext`, only after the user is authenticated or has proved
 *   ownership of their inbox) additionally exposes that user's own rows in every tenant, so a
 *   password change can revoke all of the user's sessions and tokens.
 *
 * Missing settings become NULL through `nullif(..., '')`, so the policy matches no rows.
 * FORCE ROW LEVEL SECURITY is applied in the migration so table owners are filtered too.
 */
export function tenantIsolationPolicy(tenantId: AnyPgColumn, userId?: AnyPgColumn) {
  const tenantMatch = sql`${tenantId} = nullif(current_setting('app.tenant_id', true), '')::uuid`;
  const predicate = userId
    ? sql`(${tenantMatch} or ${userId} = nullif(current_setting('app.user_id', true), '')::uuid)`
    : tenantMatch;

  return pgPolicy("tenant_isolation", {
    as: "permissive",
    for: "all",
    using: predicate,
    withCheck: predicate,
  });
}

/** For account-wide secrets with no tenant: visible only to their owner, after `setUserContext`. */
export function userOwnedPolicy(userId: AnyPgColumn) {
  const predicate = sql`${userId} = nullif(current_setting('app.user_id', true), '')::uuid`;

  return pgPolicy("user_isolation", {
    as: "permissive",
    for: "all",
    using: predicate,
    withCheck: predicate,
  });
}

/** The schools the caller may work with, set by `withTenant` and `setSchoolScope`. NULL means every school. */
const schoolScope = sql`nullif(current_setting('app.institution_ids', true), '')`;

function restrictive(predicate: SQL) {
  return pgPolicy("school_scope", {
    as: "restrictive",
    for: "all",
    using: predicate,
    withCheck: predicate,
  });
}

/**
 * Hides other schools' rows from members of some schools. Restrictive, so it only ever takes rows away from
 * what `tenant_isolation` shows. Every table with an `institution_id` needs it. With `shared`, a row
 * without a school belongs to all of them.
 */
export function schoolScopePolicy(institutionId: AnyPgColumn, options: { shared?: boolean } = {}) {
  const match = sql`${institutionId} = any(${schoolScope}::uuid[])`;
  return restrictive(options.shared
    ? sql`(${schoolScope} is null or ${institutionId} is null or ${match})`
    : sql`(${schoolScope} is null or ${match})`);
}

/** For rows that belong to a learner and have no school of their own. */
export function learnerScopePolicy(learnerId: AnyPgColumn) {
  return restrictive(sql`(${schoolScope} is null or exists (select 1 from "student"."learners" l where l.id = ${learnerId}))`);
}

/**
 * For people: they share a school with the caller, or have none yet. `also` names rows everybody may see,
 * such as administrators of the whole organisation.
 */
export function peopleScopePolicy(institutionIds: AnyPgColumn, also?: SQL) {
  return restrictive(sql`(${schoolScope} is null or ${institutionIds} = '{}' or ${institutionIds} && ${schoolScope}::uuid[]${also
    ? sql` or ${also}`
    : sql``})`);
}

/** The account the transaction acts for (`setUserContext`) always sees its own rows. */
export function ownRow(userId: AnyPgColumn): SQL {
  return sql`${userId} = nullif(current_setting('app.user_id', true), '')::uuid`;
}
