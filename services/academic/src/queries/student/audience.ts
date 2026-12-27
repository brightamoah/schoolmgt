import type { AudienceWithTenantQuery } from "@athena/contracts";
import type { DbClient, learners } from "@athena/database";
import type { SQL } from "drizzle-orm";
import { enrolments } from "@athena/database";
import { and, eq, exists, inArray, sql } from "drizzle-orm";

/** Learners at the school now that a bulk job covers, as SQL over `table`. */
export function audienceCondition(db: DbClient, table: typeof learners, query: AudienceWithTenantQuery): SQL {
  const ids = query.ids ?? [];
  return and(
    eq(table.tenantId, query.tenant_id),
    eq(table.institutionId, query.institution_id),
    eq(table.status, "active"),
    query.residency === "all"
      ? undefined
      : eq(table.residency, query.residency),
    query.scope === "learners"
      ? inArray(table.id, ids)
      : undefined,
    query.scope === "levels" || query.scope === "classes"
      ? exists(
          db
            .select({ one: sql`1` })
            .from(enrolments)
            .where(and(
              eq(enrolments.tenantId, query.tenant_id),
              eq(enrolments.learnerId, table.id),
              eq(enrolments.status, "active"),
              inArray(query.scope === "levels"
                ? enrolments.educationLevelId
                : enrolments.classGroupId, ids),
            )),
        )
      : undefined,
  )!;
}
