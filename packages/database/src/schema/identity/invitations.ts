import { sql } from "drizzle-orm";
import { index, uniqueIndex } from "drizzle-orm/pg-core";
import { peopleScopePolicy, tenantIsolationPolicy } from "../shared/tenantIsolation";
import { identitySchema, membershipRoleEnum, users } from "./users";

/** What an accepted family invitation gives access to. */
export const familySubjectEnum = identitySchema.enum("family_subject", ["guardian", "learner"]);

/**
 * An admin's invitation for one email address to join a tenant with a role. Only the SHA-256 hash
 * of the emailed token is stored. Accepting is an atomic `update … where accepted_at is null`.
 */
export const invitations = identitySchema.table(
  "invitations",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    /** Lower-cased email address. */
    email: t.text().notNull(),
    name: t.text().notNull(),
    role: membershipRoleEnum().notNull(),
    /** Schools (`tenant.institutions.id`, by value) the membership gets when the invitation is accepted. */
    institutionIds: t.uuid().array().notNull().default(sql`'{}'`),
    /** Family invitations: the guardian or learner record (by value) the account is linked to. */
    subjectType: familySubjectEnum(),
    subjectId: t.uuid(),
    invitedByUserId: t.uuid().references(() => users.id, { onDelete: "set null" }),
    tokenHash: t.text().notNull().unique(),
    expiresAt: t.timestamp({ withTimezone: true }).notNull(),
    acceptedAt: t.timestamp({ withTimezone: true }),
    acceptedByUserId: t.uuid().references(() => users.id, { onDelete: "set null" }),
    revokedAt: t.timestamp({ withTimezone: true }),
    lastSentAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  table => [
    // One open invitation per address per tenant.
    uniqueIndex("identity_invitations_open_unique")
      .on(table.tenantId, table.email)
      .where(sql`${table.acceptedAt} is null and ${table.revokedAt} is null`),
    index("identity_invitations_tenant_idx").on(table.tenantId, table.createdAt),
    tenantIsolationPolicy(table.tenantId),
    peopleScopePolicy(table.institutionIds),
  ],
);

export type Invitation = typeof invitations.$inferSelect;
