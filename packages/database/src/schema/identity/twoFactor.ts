import { sql } from "drizzle-orm";
import { index } from "drizzle-orm/pg-core";
import { userOwnedPolicy } from "../shared/tenantIsolation";
import { identitySchema, users } from "./users";

/**
 * Two-step sign-in with an authenticator app. It belongs to the account, not to one tenant, so rows
 * are visible only after `setUserContext`. A row without `confirmed_at` is an unfinished set-up.
 */
export const twoFactor = identitySchema.table(
  "two_factor",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    userId: t
      .uuid()
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: "cascade" }),
    /** AES-256-GCM ciphertext bound to the user id. */
    secretCiphertext: t.text().notNull(),
    confirmedAt: t.timestamp({ withTimezone: true }),
    /** The 30-second step of the last accepted code: a code works once. */
    lastUsedStep: t.bigint({ mode: "number" }).notNull().default(0),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    userOwnedPolicy(table.userId),
  ],
);

/** Single-use codes for a lost phone. Only hashes are stored. */
export const recoveryCodes = identitySchema.table(
  "recovery_codes",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    userId: t
      .uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    codeHash: t.text().notNull(),
    usedAt: t.timestamp({ withTimezone: true }),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  table => [
    index("identity_recovery_codes_user_idx").on(table.userId),
    userOwnedPolicy(table.userId),
  ],
);

export type TwoFactorRow = typeof twoFactor.$inferSelect;
