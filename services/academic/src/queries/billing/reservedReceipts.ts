import type { DbClient } from "@athena/database";
import { reservedReceipts } from "@athena/database";
import { and, eq, inArray, isNull } from "drizzle-orm";

export type DeviceScope = { tenantId: string; institutionId: string; reservedBy: string; deviceId: string };

/** Numbers this device may still use, oldest first. */
export async function listHeldReceipts(db: DbClient, scope: DeviceScope) {
  return db.query.reservedReceipts.findMany({
    where: {
      ...scope,
      paymentId: { isNull: true },
      releasedAt: { isNull: true },
    },
    columns: { id: true, receiptNumber: true, reservedOn: true },
    orderBy: { id: "asc" },
  });
}

export async function insertReservedReceipts(db: DbClient, values: (typeof reservedReceipts.$inferInsert)[]) {
  if (values.length > 0) await db.insert(reservedReceipts).values(values);
}

/** Marks numbers as never to be handed out again; one that was given back can still arrive with a late payment. */
export async function releaseReceipts(db: DbClient, tenantId: string, ids: string[]) {
  if (ids.length === 0) return;
  await db
    .update(reservedReceipts)
    .set({
      releasedAt: new Date(),
    })
    .where(and(eq(reservedReceipts.tenantId, tenantId), inArray(reservedReceipts.id, ids), isNull(reservedReceipts.paymentId)));
}

/** Everything of a school that was not used, for when its receipts get another format. */
export async function releaseSchoolReceipts(db: DbClient, tenantId: string, institutionId: string) {
  await db
    .update(reservedReceipts)
    .set({
      releasedAt: new Date(),
    })
    .where(and(
      eq(reservedReceipts.tenantId, tenantId),
      eq(reservedReceipts.institutionId, institutionId),
      isNull(reservedReceipts.paymentId),
      isNull(reservedReceipts.releasedAt),
    ));
}

/** A number this person reserved and no payment has used, locked until the transaction ends. */
export async function lockReservedReceipt(
  db: DbClient,
  scope: Omit<DeviceScope, "deviceId"> & { receiptNumber: string },
) {
  const [row] = await db
    .select({ id: reservedReceipts.id, reservedOn: reservedReceipts.reservedOn })
    .from(reservedReceipts)
    .where(and(
      eq(reservedReceipts.tenantId, scope.tenantId),
      eq(reservedReceipts.institutionId, scope.institutionId),
      eq(reservedReceipts.reservedBy, scope.reservedBy),
      eq(reservedReceipts.receiptNumber, scope.receiptNumber),
      isNull(reservedReceipts.paymentId),
    ))
    .for("update");
  return row ?? null;
}

export async function markReceiptUsed(db: DbClient, tenantId: string, id: string, paymentId: string) {
  await db
    .update(reservedReceipts)
    .set({ paymentId, releasedAt: null })
    .where(and(eq(reservedReceipts.tenantId, tenantId), eq(reservedReceipts.id, id), isNull(reservedReceipts.paymentId)));
}

/** The latest numbers without a payment. */
export async function listUnusedReceipts(db: DbClient, tenantId: string, institutionId: string) {
  return db.query.reservedReceipts.findMany({
    where: {
      tenantId,
      institutionId,
      paymentId: { isNull: true },
    },
    columns: {
      receiptNumber: true,
      deviceId: true,
      reservedBy: true,
      reservedOn: true,
      releasedAt: true,
    },
    orderBy: { id: "desc" },
    limit: 1000,
  });
}
