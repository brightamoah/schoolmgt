import { sql } from "drizzle-orm";
import { index, uniqueIndex } from "drizzle-orm/pg-core";
import { schoolScopePolicy, tenantIsolationPolicy } from "../shared/tenantIsolation";
import { sessions } from "./sessions";
import { identitySchema, users } from "./users";

/**
 * A browser that keeps one person's work for when there is no internet. A shared computer has a row for each
 * person. Clearing it ends its session, and the device removes everything the next time it is online.
 */
export const devices = identitySchema.table(
  "devices",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    userId: t.uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
    /** Made on the device. */
    deviceId: t.uuid().notNull(),
    /** The session it last used. */
    sessionId: t.uuid().references(() => sessions.id, { onDelete: "set null" }),
    userAgent: t.text(),
    lastSeenAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    /** An administrator allowed health notes on it. */
    healthApprovedAt: t.timestamp({ withTimezone: true }),
    healthApprovedBy: t.uuid(),
    clearedAt: t.timestamp({ withTimezone: true }),
    clearedBy: t.uuid(),
    /** When the device said that everything was removed. */
    wipedAt: t.timestamp({ withTimezone: true }),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  table => [
    uniqueIndex("identity_devices_unique").on(table.tenantId, table.userId, table.deviceId),
    index("identity_devices_seen_idx").on(table.tenantId, table.lastSeenAt),
    tenantIsolationPolicy(table.tenantId),
  ],
);

/** What a refused change was about. Mirrors `queuedKindSchema`. */
export const queuedKindEnum = identitySchema.enum("queued_kind", [
  "register",
  "marks",
  "assessment",
  "admission",
  "learner",
  "payment",
  "guardian",
  "request",
]);
export const refusedOutcomeEnum = identitySchema.enum("refused_outcome", ["sent", "discarded"]);

/** Changes from devices that a service refused, so somebody notices work that never arrived. */
export const refusedChanges = identitySchema.table(
  "refused_changes",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid(),
    userId: t.uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
    deviceId: t.uuid().notNull(),
    /** Made on the device. */
    changeId: t.uuid().notNull(),
    kind: queuedKindEnum().notNull(),
    /** What it is about, in the person's words: a class and a day, a learner. */
    name: t.text().notNull(),
    code: t.text().notNull(),
    reason: t.text().notNull(),
    madeAt: t.timestamp({ withTimezone: true }).notNull(),
    settledAt: t.timestamp({ withTimezone: true }),
    outcome: refusedOutcomeEnum(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  table => [
    uniqueIndex("identity_refused_changes_unique").on(table.tenantId, table.changeId),
    index("identity_refused_changes_open_idx").on(table.tenantId, table.createdAt),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId, { shared: true }),
  ],
);
