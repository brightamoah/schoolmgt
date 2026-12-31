import { sql } from "drizzle-orm";
import { check, index } from "drizzle-orm/pg-core";
import { schoolScopePolicy, tenantIsolationPolicy } from "../shared/tenantIsolation";
import { learners } from "../student/learners";
import { absenceReasonEnum, absenceRequestStatusEnum, attendanceSchema } from "./schema";

/** A guardian asks to excuse a learner for some days. Approved days are filled in on the register. */
export const absenceRequests = attendanceSchema.table(
  "absence_requests",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    learnerId: t.uuid().notNull().references(() => learners.id, { onDelete: "cascade" }),
    startsOn: t.date({ mode: "string" }).notNull(),
    endsOn: t.date({ mode: "string" }).notNull(),
    reason: absenceReasonEnum().notNull(),
    note: t.text(),
    status: absenceRequestStatusEnum().notNull().default("pending"),
    /** `identity.users.id`, by value. */
    requestedByUserId: t.uuid().notNull(),
    decidedByUserId: t.uuid(),
    decidedAt: t.timestamp({ withTimezone: true }),
    /** Shown to the family. */
    decisionNote: t.text(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  table => [
    index("attendance_absence_requests_list_idx").on(table.tenantId, table.institutionId, table.status, table.startsOn),
    index("attendance_absence_requests_learner_idx").on(table.learnerId, table.startsOn),
    check("attendance_absence_requests_dates_check", sql`${table.endsOn} >= ${table.startsOn}`),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

export type AbsenceRequestRow = typeof absenceRequests.$inferSelect;
