import type { DbClient } from "@athena/database";
import { sessions } from "@athena/database";
import { and, eq, isNull, ne } from "drizzle-orm";
import { membershipAccess } from "./memberships";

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
            with: membershipAccess,
            limit: 1,
          },
        },
      },
    },
  });

  return session ?? null;
}

/** Whether the person behind this session, ended or not, may no longer use this tenant. */
export async function isSessionOwnerBlocked(db: DbClient, sessionId: string, tenantId: string): Promise<boolean> {
  const session = await db.query.sessions.findFirst({
    where: { id: sessionId, tenantId },
    columns: { id: true },
    with: {
      user: {
        columns: { status: true },
        with: {
          memberships: {
            where: { tenantId },
            columns: { status: true },
            limit: 1,
          },
        },
      },
    },
  });
  if (!session) return false;
  return ["suspended", "deactivated"].includes(session.user?.status ?? "") || session.user?.memberships[0]?.status === "disabled";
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

/** Unexpired, unrevoked sessions of the user in this tenant, most recently used first. */
export async function listActiveUserSessions(db: DbClient, userId: string, tenantId: string) {
  return db.query.sessions.findMany({
    where: {
      userId,
      tenantId,
      revokedAt: { isNull: true },
      expiresAt: {
        gt: new Date(),
      },
    },
    columns: {
      id: true,
      ip: true,
      userAgent: true,
      createdAt: true,
      lastSeenAt: true,
      expiresAt: true,
    },
    orderBy: { lastSeenAt: "desc" },
    limit: 50,
  });
}

/** Revokes one session of the user in this tenant; returns false when nothing matched. */
export async function revokeUserSession(
  db: DbClient,
  input: { sessionId: string; userId: string; tenantId: string },
): Promise<boolean> {
  const revoked = await db
    .update(sessions)
    .set({
      revokedAt: new Date(),
    })
    .where(
      and(
        eq(sessions.id, input.sessionId),
        eq(sessions.userId, input.userId),
        eq(sessions.tenantId, input.tenantId),
        isNull(sessions.revokedAt),
      ),
    )
    .returning({ id: sessions.id });

  return revoked.length > 0;
}

/** Revokes every other session of the user in this tenant; returns how many were revoked. */
export async function revokeOtherTenantSessions(
  db: DbClient,
  input: { keepSessionId: string; userId: string; tenantId: string },
): Promise<number> {
  const revoked = await db
    .update(sessions)
    .set({
      revokedAt: new Date(),
    })
    .where(
      and(
        eq(sessions.userId, input.userId),
        eq(sessions.tenantId, input.tenantId),
        isNull(sessions.revokedAt),
        ne(sessions.id, input.keepSessionId),
      ),
    )
    .returning({ id: sessions.id });

  return revoked.length;
}

/** Revokes every session of the user in this tenant (used when a member is disabled). */
export async function revokeUserTenantSessions(db: DbClient, userId: string, tenantId: string) {
  await db
    .update(sessions)
    .set({
      revokedAt: new Date(),
    })
    .where(
      and(eq(sessions.userId, userId), eq(sessions.tenantId, tenantId), isNull(sessions.revokedAt)),
    );
}
