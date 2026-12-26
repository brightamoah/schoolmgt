import type { AuditArea } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { auditEvents } from "@athena/database";
import { and, eq, gte, lt } from "drizzle-orm";

export type AuditEventValues = Omit<typeof auditEvents.$inferInsert, "id" | "createdAt">;

export type AuditFilter = {
  tenantId: string;
  area?: AuditArea | undefined;
  actorUserId?: string | undefined;
  from?: Date | undefined;
  /** Exclusive. */
  before?: Date | undefined;
};

export async function insertAuditEvent(db: DbClient, values: AuditEventValues) {
  await db.insert(auditEvents).values(values);
}

/** Newest first. */
export async function listAuditEvents(db: DbClient, filter: AuditFilter, page: { limit: number; offset: number }) {
  return db.query.auditEvents.findMany({
    where: {
      tenantId: filter.tenantId,
      ...(filter.area
        ? { area: filter.area }
        : {}),
      ...(filter.actorUserId
        ? { actorUserId: filter.actorUserId }
        : {}),
      AND: [
        filter.from
          ? {
              createdAt: { gte: filter.from },
            }
          : {},
        filter.before
          ? {
              createdAt: { lt: filter.before },
            }
          : {},
      ],
    },
    orderBy: { createdAt: "desc", id: "desc" },
    limit: page.limit,
    offset: page.offset,
  });
}

/** Total for `listAuditEvents` with the same filter. */
export async function countAuditEvents(db: DbClient, filter: AuditFilter) {
  return db.$count(auditEvents, and(
    eq(auditEvents.tenantId, filter.tenantId),
    filter.area
      ? eq(auditEvents.area, filter.area)
      : undefined,
    filter.actorUserId
      ? eq(auditEvents.actorUserId, filter.actorUserId)
      : undefined,
    filter.from
      ? gte(auditEvents.createdAt, filter.from)
      : undefined,
    filter.before
      ? lt(auditEvents.createdAt, filter.before)
      : undefined,
  ));
}

/** The last known name of each subject, for events such as deletions that carry none. */
export async function findSubjectLabels(db: DbClient, tenantId: string, subjectIds: string[]) {
  if (subjectIds.length === 0) return new Map<string, string>();
  const rows = await db.query.auditEvents.findMany({
    where: {
      tenantId,
      subjectId: { in: subjectIds },
      subjectLabel: { isNotNull: true },
    },
    columns: { subjectId: true, subjectLabel: true },
    orderBy: { createdAt: "asc" },
  });
  return new Map(rows.map(row => [row.subjectId!, row.subjectLabel!]));
}
