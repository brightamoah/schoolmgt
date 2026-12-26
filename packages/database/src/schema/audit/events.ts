import { sql } from "drizzle-orm";
import { index, snakeCase } from "drizzle-orm/pg-core";
import { tenantIsolationPolicy } from "../shared/tenantIsolation";

/**
 * Who changed what. Append-only: a trigger refuses UPDATE and DELETE, and the runtime role is only
 * granted SELECT and INSERT. Written by identity-service.
 */
export const auditSchema = snakeCase.schema("audit");

/** Mirrors `auditAreaSchema` in `@athena/contracts`. */
export const auditAreaEnum = auditSchema.enum("area", [
  "account",
  "settings",
  "people",
  "academics",
  "schedule",
  "learners",
  "attendance",
  "assessment",
  "admissions",
  "finance",
]);

export const auditEvents = auditSchema.table(
  "events",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    /** By value, with no foreign key: the record must outlive the account. */
    actorUserId: t.uuid(),
    /** The name at the time, so later renames do not rewrite history. */
    actorName: t.text(),
    area: auditAreaEnum().notNull(),
    /** A key of `auditActions` in `@athena/contracts`. Text, so retired actions stay readable. */
    action: t.text().notNull(),
    subjectId: t.uuid(),
    subjectLabel: t.text(),
    ip: t.text(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  table => [
    index("audit_events_tenant_time_idx").on(table.tenantId, table.createdAt),
    index("audit_events_tenant_actor_idx").on(table.tenantId, table.actorUserId, table.createdAt),
    index("audit_events_tenant_subject_idx").on(table.tenantId, table.subjectId),
    tenantIsolationPolicy(table.tenantId),
  ],
);

export type AuditEventRow = typeof auditEvents.$inferSelect;
