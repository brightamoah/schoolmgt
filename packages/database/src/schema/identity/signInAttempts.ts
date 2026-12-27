import { sql } from "drizzle-orm";
import { index } from "drizzle-orm/pg-core";
import { identitySchema } from "./users";

/**
 * Wrong passwords per email address, across every school. Addresses without an account are counted
 * too, so the answer never tells which ones exist; that is why only a hash of the address is kept
 * and the table has no tenant.
 */
export const signInAttempts = identitySchema.table(
  "sign_in_attempts",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    emailHash: t.text().notNull().unique(),
    failures: t.integer().notNull().default(0),
    lastFailedAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    /** No password is checked before this moment. */
    lockedUntil: t.timestamp({ withTimezone: true }),
  }),
  table => [
    index("identity_sign_in_attempts_failed_idx").on(table.lastFailedAt),
  ],
);

export type SignInAttemptRow = typeof signInAttempts.$inferSelect;
