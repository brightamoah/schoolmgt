import type { DbClient } from "@athena/database";
import { recoveryCodes, twoFactor } from "@athena/database";
import { and, eq, isNotNull, isNull, lt } from "drizzle-orm";

// Every query here needs `setUserContext`: these rows belong to the account, not to a tenant.

export async function findTwoFactor(db: DbClient, userId: string) {
  const row = await db.query.twoFactor.findFirst({
    where: { userId },
  });
  return row ?? null;
}

/** Locks the row, so codes for one account are checked one after another. */
export async function lockTwoFactor(db: DbClient, userId: string) {
  const [row] = await db.select().from(twoFactor).where(eq(twoFactor.userId, userId)).for("update");
  return row ?? null;
}

/** Starts (or restarts) an unfinished set-up; false when two-step sign-in is already on. */
export async function saveTwoFactorSecret(db: DbClient, userId: string, secretCiphertext: string): Promise<boolean> {
  const rows = await db
    .insert(twoFactor)
    .values({ userId, secretCiphertext })
    .onConflictDoUpdate({
      target: twoFactor.userId,
      set: { secretCiphertext, lastUsedStep: 0 },
      setWhere: isNull(twoFactor.confirmedAt),
    })
    .returning({ id: twoFactor.id });
  return rows.length > 0;
}

export async function confirmTwoFactor(db: DbClient, userId: string) {
  await db
    .update(twoFactor)
    .set({
      confirmedAt: new Date(),
    })
    .where(eq(twoFactor.userId, userId));
}

/** Spends the time step of a code; false when it (or a later one) was already used. */
export async function useTwoFactorStep(db: DbClient, userId: string, step: number): Promise<boolean> {
  const rows = await db
    .update(twoFactor)
    .set({ lastUsedStep: step })
    .where(and(eq(twoFactor.userId, userId), lt(twoFactor.lastUsedStep, step)))
    .returning({ id: twoFactor.id });
  return rows.length > 0;
}

/** Turns two-step sign-in off; false when it was not on. */
export async function deleteTwoFactor(db: DbClient, userId: string): Promise<boolean> {
  await db.delete(recoveryCodes).where(eq(recoveryCodes.userId, userId));
  const rows = await db
    .delete(twoFactor)
    .where(and(eq(twoFactor.userId, userId), isNotNull(twoFactor.confirmedAt)))
    .returning({ id: twoFactor.id });
  return rows.length > 0;
}

export async function replaceRecoveryCodes(db: DbClient, userId: string, hashes: string[]) {
  await db.delete(recoveryCodes).where(eq(recoveryCodes.userId, userId));
  await db.insert(recoveryCodes).values(hashes.map(codeHash => ({ userId, codeHash })));
}

export async function useRecoveryCode(db: DbClient, userId: string, codeHash: string): Promise<boolean> {
  const rows = await db
    .update(recoveryCodes)
    .set({
      usedAt: new Date(),
    })
    .where(and(eq(recoveryCodes.userId, userId), eq(recoveryCodes.codeHash, codeHash), isNull(recoveryCodes.usedAt)))
    .returning({ id: recoveryCodes.id });
  return rows.length > 0;
}

export async function countRecoveryCodes(db: DbClient, userId: string) {
  return db.$count(recoveryCodes, and(eq(recoveryCodes.userId, userId), isNull(recoveryCodes.usedAt)));
}
