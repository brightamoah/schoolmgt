import type { OperatorRole } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { operatorRecoveryCodes, operators, operatorSessions, operatorTokens } from "@athena/database";
import { and, eq, gt, isNull, lt, sql, sum } from "drizzle-orm";

// Every query here needs `withConsole`: outside it these tables look empty.

export async function findOperatorByEmail(db: DbClient, email: string) {
  return await db.query.operators.findFirst({
    where: { email },
  }) ?? null;
}

export async function findOperatorById(db: DbClient, id: string) {
  return await db.query.operators.findFirst({
    where: { id },
  }) ?? null;
}

export async function listOperators(db: DbClient) {
  return db.query.operators.findMany({
    orderBy: { createdAt: "asc", id: "asc" },
    limit: 200,
  });
}

/** Makes changes to the team wait for each other, so two owners can never remove one another. */
export async function lockOwners(db: DbClient): Promise<string[]> {
  const rows = await db.select({ id: operators.id }).from(operators).where(eq(operators.role, "owner")).orderBy(operators.id).for("update");
  return rows.map(row => row.id);
}

/** Null when the address already has an account. */
export async function createOperator(db: DbClient, input: { name: string; email: string; role: OperatorRole }) {
  const [row] = await db.insert(operators).values(input).onConflictDoNothing({ target: operators.email }).returning();
  return row ?? null;
}

export async function setOperatorRole(db: DbClient, id: string, role: OperatorRole) {
  const [row] = await db.update(operators).set({ role }).where(eq(operators.id, id)).returning();
  return row ?? null;
}

/** Sessions, links and codes go with the account. */
export async function deleteOperator(db: DbClient, id: string) {
  const [row] = await db.delete(operators).where(eq(operators.id, id)).returning();
  return row ?? null;
}

export async function setOperatorPassword(db: DbClient, id: string, passwordHash: string) {
  await db.update(operators).set({ passwordHash }).where(eq(operators.id, id));
}

/** Locks the row, so codes for one account are checked one after another. */
export async function lockOperator(db: DbClient, id: string) {
  const [row] = await db.select().from(operators).where(eq(operators.id, id)).for("update");
  return row ?? null;
}

/** Starts (or restarts) an unfinished set-up; false when the authenticator app is already set up. */
export async function saveOperatorTotpSecret(db: DbClient, id: string, totpSecretCiphertext: string): Promise<boolean> {
  const rows = await db
    .update(operators)
    .set({ totpSecretCiphertext, totpLastStep: 0 })
    .where(and(eq(operators.id, id), isNull(operators.totpConfirmedAt)))
    .returning({ id: operators.id });
  return rows.length > 0;
}

/** Spends the time step of a code; false when it (or a later one) was already used. */
export async function useOperatorTotpStep(db: DbClient, id: string, step: number): Promise<boolean> {
  const rows = await db
    .update(operators)
    .set({ totpLastStep: step })
    .where(and(eq(operators.id, id), lt(operators.totpLastStep, step)))
    .returning({ id: operators.id });
  return rows.length > 0;
}

export async function confirmOperatorTotp(db: DbClient, id: string, codeHashes: string[]) {
  await db
    .update(operators)
    .set({
      totpConfirmedAt: new Date(),
    })
    .where(eq(operators.id, id));
  await db.delete(operatorRecoveryCodes).where(eq(operatorRecoveryCodes.operatorId, id));
  await db.insert(operatorRecoveryCodes).values(codeHashes.map(codeHash => ({ operatorId: id, codeHash })));
}

export async function useOperatorRecoveryCode(db: DbClient, operatorId: string, codeHash: string): Promise<boolean> {
  const rows = await db
    .update(operatorRecoveryCodes)
    .set({
      usedAt: new Date(),
    })
    .where(and(
      eq(operatorRecoveryCodes.operatorId, operatorId),
      eq(operatorRecoveryCodes.codeHash, codeHash),
      isNull(operatorRecoveryCodes.usedAt),
    ))
    .returning({ id: operatorRecoveryCodes.id });
  return rows.length > 0;
}

type NewSession = { operatorId: string; expiresAt: Date; ip: string | undefined; userAgent: string | undefined };

export async function createOperatorSession(db: DbClient, input: NewSession): Promise<string> {
  await db.delete(operatorSessions).where(lt(operatorSessions.expiresAt, new Date()));
  await db
    .update(operators)
    .set({
      lastLoginAt: new Date(),
    })
    .where(eq(operators.id, input.operatorId));
  const [row] = await db.insert(operatorSessions).values(input).returning({ id: operatorSessions.id });
  if (!row) throw new Error("Session insert returned no row.");
  return row.id;
}

/** The person behind a session that has not ended and was used since `usedAfter`. */
export async function findOperatorBySession(db: DbClient, sessionId: string, usedAfter: Date) {
  const session = await db.query.operatorSessions.findFirst({
    where: {
      id: sessionId,
      expiresAt: {
        gt: new Date(),
      },
      lastSeenAt: { gt: usedAfter },
    },
    with: { operator: true },
  });
  return session ?? null;
}

export async function touchOperatorSession(db: DbClient, sessionId: string) {
  await db
    .update(operatorSessions)
    .set({
      lastSeenAt: new Date(),
    })
    .where(eq(operatorSessions.id, sessionId));
}

export async function deleteOperatorSession(db: DbClient, sessionId: string) {
  await db.delete(operatorSessions).where(eq(operatorSessions.id, sessionId));
}

export async function deleteOperatorSessions(db: DbClient, operatorId: string) {
  await db.delete(operatorSessions).where(eq(operatorSessions.operatorId, operatorId));
}

export type OperatorTokenPurpose = typeof operatorTokens.$inferSelect["purpose"];
type NewToken = { operatorId: string; purpose: OperatorTokenPurpose; tokenHash: string; expiresAt: Date };

/** Replaces the person's unused tokens for the same purpose. */
export async function createOperatorToken(db: DbClient, input: NewToken) {
  if (input.purpose === "password") await spendOperatorTokens(db, input.operatorId, input.purpose);
  await db.insert(operatorTokens).values(input);
}

export async function spendOperatorTokens(db: DbClient, operatorId: string, purpose: OperatorTokenPurpose) {
  await db
    .update(operatorTokens)
    .set({
      usedAt: new Date(),
    })
    .where(and(
      eq(operatorTokens.operatorId, operatorId),
      eq(operatorTokens.purpose, purpose),
      isNull(operatorTokens.usedAt),
    ));
}

export async function countRecentOperatorTokens(db: DbClient, operatorId: string, purpose: OperatorTokenPurpose, since: Date) {
  return db.$count(operatorTokens, and(
    eq(operatorTokens.operatorId, operatorId),
    eq(operatorTokens.purpose, purpose),
    gt(operatorTokens.createdAt, since),
  ));
}

/** Marks a usable token as used and returns whose it is. Only one of two requests at once gets it. */
export async function consumeOperatorToken(db: DbClient, tokenHash: string, purpose: OperatorTokenPurpose) {
  const [row] = await db
    .update(operatorTokens)
    .set({
      usedAt: new Date(),
    })
    .where(and(
      eq(operatorTokens.tokenHash, tokenHash),
      eq(operatorTokens.purpose, purpose),
      isNull(operatorTokens.usedAt),
      gt(operatorTokens.expiresAt, new Date()),
    ))
    .returning({ operatorId: operatorTokens.operatorId });
  return row?.operatorId ?? null;
}

/** Counts a try against a sign-in challenge; null when it is used, expired or out of tries. */
export async function useOperatorChallengeAttempt(db: DbClient, tokenHash: string, limit: number) {
  const [row] = await db
    .update(operatorTokens)
    .set({
      attempts: sql`${operatorTokens.attempts} + 1`,
    })
    .where(and(
      eq(operatorTokens.tokenHash, tokenHash),
      eq(operatorTokens.purpose, "sign_in_challenge"),
      isNull(operatorTokens.usedAt),
      gt(operatorTokens.expiresAt, new Date()),
      lt(operatorTokens.attempts, limit),
    ))
    .returning({ operatorId: operatorTokens.operatorId });
  return row?.operatorId ?? null;
}

/** Codes tried since `since` over every unfinished sign-in. */
export async function countOperatorCodeAttempts(db: DbClient, operatorId: string, since: Date): Promise<number> {
  // Aggregate: the relational API has no sum().
  const [row] = await db
    .select({
      total: sum(operatorTokens.attempts).mapWith(Number),
    })
    .from(operatorTokens)
    .where(and(
      eq(operatorTokens.operatorId, operatorId),
      eq(operatorTokens.purpose, "sign_in_challenge"),
      isNull(operatorTokens.usedAt),
      gt(operatorTokens.createdAt, since),
    ));
  return row?.total ?? 0;
}
