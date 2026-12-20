import type { DbClient } from "@athena/database";
import { sessions } from "@athena/database";
import { and, eq, isNull, ne } from "drizzle-orm";

type CreateSessionInput = {
  id: string;
  tenantId: string;
  userId: string;
  expiresAt: Date;
  ip?: string | undefined;
  userAgent?: string | undefined;
};

export async function createSession(db: DbClient, input: CreateSessionInput) {
  await db.insert(sessions).values({
    id: input.id,
    tenantId: input.tenantId,
    userId: input.userId,
    expiresAt: input.expiresAt,
    ip: input.ip ?? null,
    userAgent: input.userAgent ?? null,
  });
}

export async function revokeSession(db: DbClient, sessionId: string, tenantId: string) {
  await db
    .update(sessions)
    .set({
      revokedAt: new Date(),
    })
    .where(
      and(eq(sessions.id, sessionId), eq(sessions.tenantId, tenantId), isNull(sessions.revokedAt)),
    );
}

/**
 * An unexpired, unrevoked session in the tenant, with its user and that user's membership in the
 * same tenant (used for the live role and status).
 */
export async function findActiveSession(db: DbClient, sessionId: string, tenantId: string) {
  const session = await db.query.sessions.findFirst({
    where: {
      id: sessionId,
      tenantId,
      revokedAt: { isNull: true },
      expiresAt: {
        gt: new Date(),
      },
    },
    with: {
      user: {
        with: {
          memberships: {
            where: { tenantId },
            limit: 1,
          },
        },
      },
    },
  });

  return session ?? null;
}

export async function touchSession(db: DbClient, sessionId: string) {
  await db.update(sessions).set({
    lastSeenAt: new Date(),
  }).where(eq(sessions.id, sessionId));
}

/** Needs `setUserContext` so RLS exposes the user's sessions in every tenant. */
export async function revokeAllUserSessions(db: DbClient, userId: string) {
  await db
    .update(sessions)
    .set({
      revokedAt: new Date(),
    })
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
}

/** Needs `setUserContext` so RLS exposes the user's sessions in every tenant. */
export async function revokeOtherUserSessions(db: DbClient, userId: string, keepSessionId: string) {
  await db
    .update(sessions)
    .set({
      revokedAt: new Date(),
    })
    .where(
      and(eq(sessions.userId, userId), isNull(sessions.revokedAt), ne(sessions.id, keepSessionId)),
    );
}
