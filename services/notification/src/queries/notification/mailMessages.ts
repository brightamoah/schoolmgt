import type { MailBatchCounts, MailMessageStatus, MailTemplate } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { mailMessages } from "@athena/database";
import { and, count, desc, eq, inArray, lt, lte, sql } from "drizzle-orm";

export type NewMailMessage = Pick<
  typeof mailMessages.$inferInsert,
  "tenantId" | "template" | "recipient" | "subject" | "batchId" | "dedupeKey" | "dataCiphertext"
>;

/** Leaves out messages whose key was queued before, and returns the new ones. */
export async function insertMailMessages(db: DbClient, values: NewMailMessage[]) {
  return db
    .insert(mailMessages)
    .values(values)
    .onConflictDoNothing({
      target: [mailMessages.tenantId, mailMessages.dedupeKey],
    })
    .returning({ id: mailMessages.id, template: mailMessages.template });
}

/**
 * When an email is due is decided by the database's clock alone. The server's clock can be seconds behind, and a
 * new email would then not be due yet and be left waiting.
 */
const NOW = sql`now()`;

/** Gives up on emails that a newer one of the same kind replaces, before they are tried again. */
export async function dropReplacedMail(
  db: DbClient,
  tenantId: string,
  template: MailTemplate,
  recipients: string[],
): Promise<void> {
  if (recipients.length === 0) return;
  await db
    .update(mailMessages)
    .set({ status: "failed", lastError: "Replaced by a newer email.", dataCiphertext: null })
    .where(and(
      eq(mailMessages.tenantId, tenantId),
      eq(mailMessages.template, template),
      inArray(mailMessages.recipient, recipients),
      eq(mailMessages.status, "queued"),
    ));
}

/** Takes the messages that are due. Two deliveries at the same time never get the same one. */
export async function claimMailMessages(db: DbClient, tenantId: string, ids: string[]) {
  return db
    .update(mailMessages)
    .set({ status: "sending", claimedAt: NOW })
    .where(and(
      eq(mailMessages.tenantId, tenantId),
      inArray(mailMessages.id, ids),
      eq(mailMessages.status, "queued"),
      lte(mailMessages.nextAttemptAt, NOW),
    ))
    .returning();
}

export async function markMailSent(db: DbClient, tenantId: string, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await db
    .update(mailMessages)
    .set({
      status: "sent",
      sentAt: NOW,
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
  values: { attempts: number; lastError: string; retryInSeconds: number | null; forgetData: boolean },
): Promise<void> {
  await db
    .update(mailMessages)
    .set({
      status: values.retryInSeconds === null
        ? "failed"
        : "queued",
      attempts: values.attempts,
      lastError: values.lastError,
      claimedAt: null,
      ...(values.retryInSeconds === null
        ? {}
        : { nextAttemptAt: sql`now() + make_interval(secs => ${values.retryInSeconds})` }),
      ...(values.forgetData
        ? { dataCiphertext: null }
        : {}),
    })
    .where(and(eq(mailMessages.tenantId, tenantId), eq(mailMessages.id, id)));
}

/** Starts a failed message again. Null when it is not there or did not fail. */
export async function requeueMailMessage(db: DbClient, tenantId: string, id: string) {
  const [row] = await db
    .update(mailMessages)
    .set({ status: "queued", attempts: 0, nextAttemptAt: NOW })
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

/** The newest email of this kind to each address. */
export async function listLatestMail(db: DbClient, tenantId: string, template: MailTemplate, recipients: string[]) {
  return db
    .selectDistinctOn([mailMessages.recipient], {
      recipient: mailMessages.recipient,
      status: mailMessages.status,
      lastError: mailMessages.lastError,
      createdAt: mailMessages.createdAt,
    })
    .from(mailMessages)
    .where(and(
      eq(mailMessages.tenantId, tenantId),
      eq(mailMessages.template, template),
      inArray(mailMessages.recipient, recipients),
    ))
    .orderBy(mailMessages.recipient, desc(mailMessages.createdAt), desc(mailMessages.id));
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
    columns: { id: true, tenantId: true, template: true },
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
