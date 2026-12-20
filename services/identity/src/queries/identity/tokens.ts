import type { DbClient } from "@athena/database";
import { authTokens } from "@athena/database";
import { and, eq, gt, isNull } from "drizzle-orm";

export type AuthTokenPurpose = "email_verification" | "password_reset";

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
