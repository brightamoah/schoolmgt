import type { MailBatchCounts, MailMessageStatus } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { mailMessages } from "@athena/database";
import { and, count, eq, inArray, lt, lte } from "drizzle-orm";

export type NewMailMessage = Pick<
  typeof mailMessages.$inferInsert,
  "tenantId" | "template" | "recipient" | "subject" | "batchId" | "dedupeKey" | "dataCiphertext"
>;

/** Leaves out messages whose key was queued before, and returns the ids of the new ones. */
export async function insertMailMessages(db: DbClient, values: NewMailMessage[]): Promise<string[]> {
  const rows = await db
    .insert(mailMessages)
    .values(values)
    .onConflictDoNothing({
      target: [mailMessages.tenantId, mailMessages.dedupeKey],
    })
    .returning({ id: mailMessages.id });
  return rows.map(row => row.id);
}

/** Takes the messages that are due. Two deliveries at the same time never get the same one. */
export async function claimMailMessages(db: DbClient, tenantId: string, ids: string[], now: Date) {
  return db
    .update(mailMessages)
    .set({ status: "sending", claimedAt: now })
    .where(and(
      eq(mailMessages.tenantId, tenantId),
      inArray(mailMessages.id, ids),
      eq(mailMessages.status, "queued"),
      lte(mailMessages.nextAttemptAt, now),
    ))
    .returning();
}

export async function markMailSent(db: DbClient, tenantId: string, ids: string[], now: Date): Promise<void> {
  if (ids.length === 0) return;
  await db
    .update(mailMessages)
    .set({
      status: "sent",
      sentAt: now,
      dataCiphertext: null,
      lastError: null,
      claimedAt: null,
    })
    .where(and(eq(mailMessages.tenantId, tenantId), inArray(mailMessages.id, ids)));
}

export async function markMailFailed(
  db: DbClient,
  tenantId: string,
  id: string,
  values: { attempts: number; lastError: string; retryAt: Date | null; forgetData: boolean },
): Promise<void> {
  await db
    .update(mailMessages)
    .set({
      status: values.retryAt
        ? "queued"
        : "failed",
      attempts: values.attempts,
      lastError: values.lastError,
      claimedAt: null,
      ...(values.retryAt
        ? { nextAttemptAt: values.retryAt }
        : {}),
      ...(values.forgetData
        ? { dataCiphertext: null }
        : {}),
    })
    .where(and(eq(mailMessages.tenantId, tenantId), eq(mailMessages.id, id)));
}

/** Starts a failed message again. Null when it is not there or did not fail. */
export async function requeueMailMessage(db: DbClient, tenantId: string, id: string, now: Date) {
  const [row] = await db
    .update(mailMessages)
    .set({ status: "queued", attempts: 0, nextAttemptAt: now })
    .where(and(
      eq(mailMessages.tenantId, tenantId),
      eq(mailMessages.id, id),
      eq(mailMessages.status, "failed"),
    ))
    .returning();
  return row ?? null;
}

export async function findMailMessage(db: DbClient, tenantId: string, id: string) {
  const row = await db.query.mailMessages.findFirst({
    where: { tenantId, id },
    columns: { dataCiphertext: false },
  });
  return row ?? null;
}

export async function listMailMessages(
  db: DbClient,
  tenantId: string,
  options: { status?: MailMessageStatus | undefined; page: number; pageSize: number },
) {
  const { status, page, pageSize } = options;
  const [rows, total] = await Promise.all([
    db.query.mailMessages.findMany({
      where: {
        tenantId,
        ...(status
          ? { status }
          : {}),
      },
      columns: { dataCiphertext: false },
      orderBy: { createdAt: "desc", id: "desc" },
      limit: pageSize,
      offset: (page - 1) * pageSize,
    }),
    db.$count(mailMessages, and(
      eq(mailMessages.tenantId, tenantId),
      status
        ? eq(mailMessages.status, status)
        : undefined,
    )),
  ]);
  return { rows, total };
}

export async function countMailBatches(
  db: DbClient,
  tenantId: string,
  batchIds: string[],
): Promise<Record<string, MailBatchCounts>> {
  const rows = await db
    .select({
      batchId: mailMessages.batchId,
      status: mailMessages.status,
      total: count(),
    })
    .from(mailMessages)
    .where(and(eq(mailMessages.tenantId, tenantId), inArray(mailMessages.batchId, batchIds)))
    .groupBy(mailMessages.batchId, mailMessages.status);

  const counts: Record<string, MailBatchCounts> = {};
  for (const { batchId, status, total } of rows) {
    const batch = counts[batchId!] ??= { waiting: 0, sent: 0, failed: 0 };
    batch[status === "sent" || status === "failed"
      ? status
      : "waiting"] += total;
  }
  return counts;
}

/** Messages whose delivery stopped halfway. Run inside `withMailWorker`. */
export async function releaseStuckMail(db: DbClient, claimedBefore: Date): Promise<void> {
  await db
    .update(mailMessages)
    .set({ status: "queued", claimedAt: null })
    .where(and(eq(mailMessages.status, "sending"), lt(mailMessages.claimedAt, claimedBefore)));
}

/** Messages that should have been tried by now, in every school. Run inside `withMailWorker`. */
export async function listOverdueMail(db: DbClient, dueBefore: Date, limit: number) {
  return db.query.mailMessages.findMany({
    where: {
      status: "queued",
      nextAttemptAt: { lt: dueBefore },
    },
    columns: { id: true, tenantId: true },
    orderBy: { nextAttemptAt: "asc" },
    limit,
  });
}

/** Run inside `withMailWorker`. */
export async function deleteOldMail(db: DbClient, createdBefore: Date): Promise<number> {
  const rows = await db
    .delete(mailMessages)
    .where(lt(mailMessages.createdAt, createdBefore))
    .returning({ id: mailMessages.id });
  return rows.length;
}
