import { sql } from "drizzle-orm";
import { index } from "drizzle-orm/pg-core";
import { tenantIsolationPolicy } from "../shared/tenantIsolation";
import { identitySchema, users } from "./users";

export const sessions = identitySchema.table(
  "sessions",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    userId: t
      .uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: t.timestamp({ withTimezone: true }).notNull(),
    revokedAt: t.timestamp({ withTimezone: true }),
    lastSeenAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    ip: t.text(),
    userAgent: t.text(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  table => [
    index("identity_sessions_user_idx").on(table.userId),
    tenantIsolationPolicy(table.tenantId, table.userId),
  ],
);

export type Session = typeof sessions.$inferSelect;
