import { sql } from "drizzle-orm";
import { index } from "drizzle-orm/pg-core";
import { consolePolicy, platformSchema } from "./schema";

/** `owner` also decides who else gets in; `member` manages schools and requests. */
export const operatorRoleEnum = platformSchema.enum("operator_role", ["owner", "member"]);

export const operatorTokenPurposeEnum = platformSchema.enum("operator_token_purpose", [
  /** An emailed link to choose a password, for a new account or a forgotten one. */
  "password",
  /** Password accepted; waiting for the code of the authenticator app. */
  "sign_in_challenge",
]);

/**
 * People who run the whole system. These accounts are separate from `identity.users`: a school
 * account can never become one, and an operator belongs to no school. The first owner is added by
 * hand as the database owner (hosting guide, section 6.2); an owner adds the others in the console.
 */
export const operators = platformSchema.table(
  "operators",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    /** Lower-cased email address. */
    email: t.text().notNull().unique(),
    name: t.text().notNull(),
    role: operatorRoleEnum().notNull().default("member"),
    /** Null until the person chose one through the emailed link. */
    passwordHash: t.text(),
    /** AES-256-GCM ciphertext bound to the operator's id. */
    totpSecretCiphertext: t.text(),
    /** Null while the authenticator app is not set up; the first sign-in does it. */
    totpConfirmedAt: t.timestamp({ withTimezone: true }),
    /** The 30-second step of the last accepted code: a code works once. */
    totpLastStep: t.bigint({ mode: "number" }).notNull().default(0),
    lastLoginAt: t.timestamp({ withTimezone: true }),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  () => [
    consolePolicy(),
  ],
);

/** Single-use codes for a lost phone. Only hashes are stored. */
export const operatorRecoveryCodes = platformSchema.table(
  "operator_recovery_codes",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    operatorId: t
      .uuid()
      .notNull()
      .references(() => operators.id, { onDelete: "cascade" }),
    codeHash: t.text().notNull(),
    usedAt: t.timestamp({ withTimezone: true }),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  table => [
    index("platform_operator_recovery_codes_operator_idx").on(table.operatorId),
    consolePolicy(),
  ],
);

export const operatorSessions = platformSchema.table(
  "operator_sessions",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    operatorId: t
      .uuid()
      .notNull()
      .references(() => operators.id, { onDelete: "cascade" }),
    expiresAt: t.timestamp({ withTimezone: true }).notNull(),
    lastSeenAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    ip: t.text(),
    userAgent: t.text(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  table => [
    index("platform_operator_sessions_operator_idx").on(table.operatorId),
    consolePolicy(),
  ],
);

export const operatorTokens = platformSchema.table(
  "operator_tokens",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    operatorId: t
      .uuid()
      .notNull()
      .references(() => operators.id, { onDelete: "cascade" }),
    purpose: operatorTokenPurposeEnum().notNull(),
    tokenHash: t.text().notNull().unique(),
    expiresAt: t.timestamp({ withTimezone: true }).notNull(),
    /** Wrong codes entered against a sign-in challenge. */
    attempts: t.integer().notNull().default(0),
    usedAt: t.timestamp({ withTimezone: true }),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  table => [
    index("platform_operator_tokens_operator_idx").on(table.operatorId, table.purpose, table.createdAt),
    consolePolicy(),
  ],
);

export type Operator = typeof operators.$inferSelect;
