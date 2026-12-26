import { sql } from "drizzle-orm";
import { index } from "drizzle-orm/pg-core";
import { tenantIsolationPolicy } from "../shared/tenantIsolation";
import { identitySchema, users } from "./users";

export const authTokenPurposeEnum = identitySchema.enum("auth_token_purpose", [
  "email_verification",
  "password_reset",
  /** Password accepted; waiting for the code of the authenticator app. */
  "sign_in_challenge",
]);

export const authTokens = identitySchema.table(
  "auth_tokens",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    userId: t
      .uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    purpose: authTokenPurposeEnum().notNull(),
    tokenHash: t.text().notNull().unique(),
    expiresAt: t.timestamp({ withTimezone: true }).notNull(),
    /** Wrong codes entered against a sign-in challenge. */
    attempts: t.integer().notNull().default(0),
    usedAt: t.timestamp({ withTimezone: true }),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  table => [
    index("identity_auth_tokens_user_purpose_idx").on(table.userId, table.purpose, table.usedAt),
    tenantIsolationPolicy(table.tenantId, table.userId),
  ],
);

export type AuthToken = typeof authTokens.$inferSelect;
