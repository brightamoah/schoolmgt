import { sql } from "drizzle-orm";
import { index } from "drizzle-orm/pg-core";
import { schoolScopePolicy, tenantIsolationPolicy } from "../shared/tenantIsolation";
import { learners } from "../student/learners";
import { billingSchema } from "./schema";

/** A fee reminder that was sent, so nobody is reminded twice in a few days. */
export const feeReminders = billingSchema.table(
  "reminders",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    learnerId: t.uuid().notNull().references(() => learners.id, { onDelete: "cascade" }),
    /** What was owed when it was sent. */
    balanceMinor: t.bigint({ mode: "number" }).notNull(),
    /** `identity.users.id`, by value. */
    sentByUserId: t.uuid().notNull(),
    sentAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  table => [
    index("billing_reminders_learner_idx").on(table.tenantId, table.learnerId, table.sentAt),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

export type FeeReminderRow = typeof feeReminders.$inferSelect;
