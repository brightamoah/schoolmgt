import type { AssignableRole, FamilySubjectType } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { invitations } from "@athena/database";
import { and, eq, gt, inArray, isNull, lte, sql } from "drizzle-orm";

export type CreateInvitationInput = {
  tenantId: string;
  email: string;
  name: string;
  role: AssignableRole;
  institutionIds?: string[];
  /** Null when the owner console sent it: its people have no school account. */
  invitedByUserId: string | null;
  tokenHash: string;
  expiresAt: Date;
  subjectType?: FamilySubjectType;
  subjectId?: string;
};

const inviterColumns = {
  columns: { name: true },
} as const;

/** Invitations of the tenant, newest first. `includeClosed` adds accepted and revoked ones. */
export async function listInvitations(db: DbClient, tenantId: string, includeClosed: boolean) {
  return db.query.invitations.findMany({
    where: includeClosed
      ? { tenantId }
      : {
          tenantId,
          acceptedAt: { isNull: true },
          revokedAt: { isNull: true },
        },
    with: { invitedBy: inviterColumns },
    orderBy: { createdAt: "desc", id: "desc" },
    limit: 500,
  });
}

export async function findInvitationById(db: DbClient, tenantId: string, id: string) {
  const invitation = await db.query.invitations.findFirst({
    where: { id, tenantId },
    with: { invitedBy: inviterColumns },
  });

  return invitation ?? null;
}

export async function listInvitationsById(db: DbClient, tenantId: string, ids: string[]) {
  return db.query.invitations.findMany({
    where: {
      id: { in: ids },
      tenantId,
    },
    with: { invitedBy: inviterColumns },
    orderBy: { createdAt: "desc", id: "desc" },
  });
}

/** The invitation that is neither accepted nor revoked (expired ones included) for the address. */
export async function findOpenInvitationByEmail(db: DbClient, tenantId: string, email: string) {
  const invitation = await db.query.invitations.findFirst({
    where: {
      tenantId,
      email,
      acceptedAt: { isNull: true },
      revokedAt: { isNull: true },
    },
    columns: { id: true, subjectType: true, subjectId: true },
  });

  return invitation ?? null;
}

/** Open invitations (expired ones included) for any of these addresses. */
export async function listOpenInvitationsByEmail(db: DbClient, tenantId: string, emails: string[]) {
  return db.query.invitations.findMany({
    where: {
      tenantId,
      email: { in: emails },
      acceptedAt: { isNull: true },
      revokedAt: { isNull: true },
    },
    columns: {
      id: true,
      email: true,
      subjectType: true,
      subjectId: true,
      lastSentAt: true,
    },
  });
}

/** A pending (open and unexpired) invitation by the hash of its emailed token. */
export async function findPendingInvitationByTokenHash(
  db: DbClient,
  tenantId: string,
  tokenHash: string,
) {
  const invitation = await db.query.invitations.findFirst({
    where: {
      tenantId,
      tokenHash,
      acceptedAt: { isNull: true },
      revokedAt: { isNull: true },
      expiresAt: {
        gt: new Date(),
      },
    },
  });

  return invitation ?? null;
}

export async function createInvitation(db: DbClient, input: CreateInvitationInput) {
  const [invitation] = await db.insert(invitations).values(input).returning();
  return invitation ?? null;
}

/** Saves many together. An address that got an open invitation in the meantime is left out of the answer. */
export async function createInvitations(db: DbClient, values: CreateInvitationInput[]) {
  if (values.length === 0) return [];
  return db.insert(invitations).values(values).onConflictDoNothing().returning();
}

/** Revokes open invitations and returns the ids of those that were still open. */
export async function revokeInvitations(db: DbClient, tenantId: string, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const revoked = await db
    .update(invitations)
    .set({
      revokedAt: new Date(),
    })
    .where(
      and(
        inArray(invitations.id, ids),
        eq(invitations.tenantId, tenantId),
        isNull(invitations.acceptedAt),
        isNull(invitations.revokedAt),
      ),
    )
    .returning({ id: invitations.id });
  return new Set(revoked.map(row => row.id));
}

/**
 * Rotates the token and extends the expiry of an open invitation. The `last_sent_at` predicate makes
 * concurrent resends race on the update: only one gets a row back.
 */
export async function rotateInvitationToken(
  db: DbClient,
  input: { id: string; tenantId: string; tokenHash: string; expiresAt: Date; sentBefore: Date },
) {
  const [invitation] = await db
    .update(invitations)
    .set({
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      lastSentAt: new Date(),
    })
    .where(
      and(
        eq(invitations.id, input.id),
        eq(invitations.tenantId, input.tenantId),
        isNull(invitations.acceptedAt),
        isNull(invitations.revokedAt),
        lte(invitations.lastSentAt, input.sentBefore),
      ),
    )
    .returning();

  return invitation ?? null;
}

/** The same for many at once, each with its own token. Answers only those that were really renewed. */
export async function rotateInvitationTokens(
  db: DbClient,
  input: { tenantId: string; tokenHashes: Map<string, string>; expiresAt: Date; sentBefore: Date },
) {
  if (input.tokenHashes.size === 0) return [];
  const choices = [...input.tokenHashes].map(([id, hash]) => sql`when ${invitations.id} = ${id}::uuid then ${hash}::text`);
  return db
    .update(invitations)
    .set({
      tokenHash: sql`case ${sql.join(choices, sql` `)} end`,
      expiresAt: input.expiresAt,
      lastSentAt: new Date(),
    })
    .where(
      and(
        inArray(invitations.id, [
          ...input.tokenHashes.keys(),
        ]),
        eq(invitations.tenantId, input.tenantId),
        isNull(invitations.acceptedAt),
        isNull(invitations.revokedAt),
        lte(invitations.lastSentAt, input.sentBefore),
      ),
    )
    .returning();
}

/** Revokes an open invitation; returns false when it was already accepted or revoked. */
export async function revokeInvitation(db: DbClient, tenantId: string, id: string): Promise<boolean> {
  const revoked = await db
    .update(invitations)
    .set({
      revokedAt: new Date(),
    })
    .where(
      and(
        eq(invitations.id, id),
        eq(invitations.tenantId, tenantId),
        isNull(invitations.acceptedAt),
        isNull(invitations.revokedAt),
      ),
    )
    .returning({ id: invitations.id });

  return revoked.length > 0;
}

/**
 * Atomically marks a pending invitation as accepted and returns it. Concurrent requests with the
 * same token race on the conditional update; only one gets a row back.
 */
export async function consumeInvitation(db: DbClient, tenantId: string, tokenHash: string) {
  const [invitation] = await db
    .update(invitations)
    .set({
      acceptedAt: new Date(),
    })
    .where(
      and(
        eq(invitations.tokenHash, tokenHash),
        eq(invitations.tenantId, tenantId),
        isNull(invitations.acceptedAt),
        isNull(invitations.revokedAt),
        gt(invitations.expiresAt, new Date()),
      ),
    )
    .returning();

  return invitation ?? null;
}

export async function setInvitationAcceptedBy(db: DbClient, id: string, userId: string) {
  await db
    .update(invitations)
    .set({ acceptedByUserId: userId })
    .where(eq(invitations.id, id));
}

/** The newest invitation to run the school, whatever became of it. */
export async function findLatestAdminInvitation(db: DbClient, tenantId: string) {
  const invitation = await db.query.invitations.findFirst({
    where: { tenantId, role: "tenant_admin" },
    orderBy: { createdAt: "desc", id: "desc" },
  });

  return invitation ?? null;
}

/** Stops every administrator link that was not used yet. */
export async function revokeOpenAdminInvitations(db: DbClient, tenantId: string) {
  await db
    .update(invitations)
    .set({
      revokedAt: new Date(),
    })
    .where(
      and(
        eq(invitations.tenantId, tenantId),
        eq(invitations.role, "tenant_admin"),
        isNull(invitations.acceptedAt),
        isNull(invitations.revokedAt),
      ),
    );
}
