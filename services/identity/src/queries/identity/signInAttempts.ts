import type { DbClient } from "@athena/database";
import { signInAttempts } from "@athena/database";
import { eq, lt, sql } from "drizzle-orm";

/** Wrong passwords before the first pause; every further one doubles it, up to an hour. */
const FREE_ATTEMPTS = 5;
const MAX_PAUSE_MINUTES = 60;
/** A quiet day starts the count again. */
const FORGET_AFTER = sql`interval '1 day'`;

export async function findSignInPause(db: DbClient, emailHash: string): Promise<Date | null> {
  const row = await db.query.signInAttempts.findFirst({
    where: {
      emailHash,
      lockedUntil: {
        gt: new Date(),
      },
    },
    columns: { lockedUntil: true },
  });
  return row?.lockedUntil ?? null;
}

/** Counts a wrong password in one statement, so guesses sent together are all counted. */
export async function countSignInFailure(db: DbClient, emailHash: string): Promise<Date | null> {
  const failures = sql`case when ${signInAttempts.lastFailedAt} < now() - ${FORGET_AFTER} then 1 else ${signInAttempts.failures} + 1 end`;
  const [row] = await db
    .insert(signInAttempts)
    .values({ emailHash, failures: 1 })
    .onConflictDoUpdate({
      target: signInAttempts.emailHash,
      set: {
        failures,
        lastFailedAt: sql`now()`,
        lockedUntil: sql`case when ${failures} >= ${FREE_ATTEMPTS}
          then now() + least(${MAX_PAUSE_MINUTES}, power(2, least(${failures} - ${FREE_ATTEMPTS}, 10))) * interval '1 minute'
          end`,
      },
    })
    .returning({ lockedUntil: signInAttempts.lockedUntil });
  return row?.lockedUntil ?? null;
}

/** After the right password or a new one. Also drops counts nobody needs any more. */
export async function clearSignInFailures(db: DbClient, emailHash: string) {
  await db.delete(signInAttempts).where(eq(signInAttempts.emailHash, emailHash));
  await db.delete(signInAttempts).where(lt(signInAttempts.lastFailedAt, sql`now() - ${FORGET_AFTER}`));
}
