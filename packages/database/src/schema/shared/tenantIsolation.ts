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
