import type { DbClient } from "@athena/database";
import { authTokens } from "@athena/database";
import { and, eq, gt, isNull, lt, sql, sum } from "drizzle-orm";

export type AuthTokenPurpose = "email_verification" | "password_reset" | "sign_in_challenge";

type CreateAuthTokenInput = {
  id: string;
  tenantId: string;
  userId: string;
  purpose: AuthTokenPurpose;
  tokenHash: string;
  expiresAt: Date;
};

type ConsumeAuthTokenInput = {
  tokenHash: string;
  purpose: AuthTokenPurpose;
  tenantId: string;
};

export async function createAuthToken(db: DbClient, input: CreateAuthTokenInput) {
  await db.insert(authTokens).values(input);
}

/**
 * Atomically marks a usable token as used and returns it. Concurrent requests with the same token
 * race on the conditional update; only one gets a row back.
 */
export async function consumeAuthToken(db: DbClient, input: ConsumeAuthTokenInput) {
  const [token] = await db
    .update(authTokens)
    .set({
      usedAt: new Date(),
    })
    .where(
      and(
        eq(authTokens.tokenHash, input.tokenHash),
        eq(authTokens.purpose, input.purpose),
        eq(authTokens.tenantId, input.tenantId),
        isNull(authTokens.usedAt),
        gt(authTokens.expiresAt, new Date()),
      ),
    )
    .returning({
      id: authTokens.id,
      userId: authTokens.userId,
      tenantId: authTokens.tenantId,
    });

  return token ?? null;
}

export async function invalidateAuthTokens(db: DbClient, userId: string, purpose: AuthTokenPurpose) {
  await db
    .update(authTokens)
    .set({
      usedAt: new Date(),
    })
    .where(
      and(eq(authTokens.userId, userId), eq(authTokens.purpose, purpose), isNull(authTokens.usedAt)),
    );
}

/** Tokens issued since `since`; used to throttle email sends per user. */
export async function countRecentAuthTokens(
  db: DbClient,
  userId: string,
  purpose: AuthTokenPurpose,
  since: Date,
) {
  return db.$count(
    authTokens,
    and(
      eq(authTokens.userId, userId),
      eq(authTokens.purpose, purpose),
      gt(authTokens.createdAt, since),
    ),
  );
}

/** Invalidates every unused token of the user. Needs `setUserContext` to reach every tenant. */
export async function invalidateAllUserAuthTokens(db: DbClient, userId: string) {
  await db
    .update(authTokens)
    .set({
      usedAt: new Date(),
    })
    .where(and(eq(authTokens.userId, userId), isNull(authTokens.usedAt)));
}

/**
 * Counts a try against a sign-in challenge and returns whose it is. The conditional update makes
 * the limit hold for parallel requests too; null when it is used, expired or out of tries.
 */
export async function useChallengeAttempt(db: DbClient, input: { tokenHash: string; tenantId: string; limit: number }) {
  const [token] = await db
    .update(authTokens)
    .set({
      attempts: sql`${authTokens.attempts} + 1`,
    })
    .where(and(
      eq(authTokens.tokenHash, input.tokenHash),
      eq(authTokens.purpose, "sign_in_challenge"),
      eq(authTokens.tenantId, input.tenantId),
      isNull(authTokens.usedAt),
      gt(authTokens.expiresAt, new Date()),
      lt(authTokens.attempts, input.limit),
    ))
    .returning({ id: authTokens.id, userId: authTokens.userId });
  return token ?? null;
}

/** Wrong codes since `since` over every unfinished sign-in. Needs `setUserContext`. */
export async function countFailedCodes(db: DbClient, userId: string, since: Date): Promise<number> {
  // Aggregate: the relational API has no sum().
  const [row] = await db
    .select({
      total: sum(authTokens.attempts).mapWith(Number),
    })
    .from(authTokens)
    .where(and(
      eq(authTokens.userId, userId),
      eq(authTokens.purpose, "sign_in_challenge"),
      isNull(authTokens.usedAt),
      gt(authTokens.createdAt, since),
    ));
  return row?.total ?? 0;
}
