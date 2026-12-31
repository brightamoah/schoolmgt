import { sql } from "drizzle-orm";
import { uniqueIndex } from "drizzle-orm/pg-core";
import { tenantIsolationPolicy } from "../shared/tenantIsolation";
import { academicSchema } from "./calendar";

/** What a device may send later. Each kind has its own route. */
export const changeKindEnum = academicSchema.enum("change_kind", [
  "attendance_register",
  "mark_sheet",
  "assessment",
  "learner_admission",
  "learner_details",
  "payment",
  "learner_class",
  "learner_status",
  "guardian",
  "learner_photo",
  "announcement",
  "invoice",
  "results",
]);

/**
 * Changes from devices that were already carried out. The row is written in the same transaction as the
 * change, so a change that arrives twice counts once. Rows are never updated or deleted.
 */
export const appliedChanges = academicSchema.table(
  "applied_changes",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    /** Made on the device. */
    changeId: t.uuid().notNull(),
    kind: changeKindEnum().notNull(),
    userId: t.uuid().notNull(),
    /** The record it changed. Empty for changes from before this was kept. */
    target: t.text(),
    /** When the person made it, by the clock of their device. */
    madeAt: t.timestamp({ withTimezone: true }).notNull(),
    appliedAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  table => [
    uniqueIndex("academic_applied_changes_unique").on(table.tenantId, table.changeId),
    tenantIsolationPolicy(table.tenantId),
  ],
);

export type AppliedChange = typeof appliedChanges.$inferSelect;
