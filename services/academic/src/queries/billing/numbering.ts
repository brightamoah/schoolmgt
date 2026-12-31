import type { NumberFormat, NumberKind } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { billingCounters, numberFormats } from "@athena/database";
import { sql } from "drizzle-orm";

export type NumberScope = { tenantId: string; institutionId: string; kind: NumberKind };

export async function findNumberFormat(db: DbClient, scope: NumberScope): Promise<NumberFormat | null> {
  const row = await db.query.numberFormats.findFirst({
    where: scope,
    columns: { pattern: true, digits: true, reset: true },
  });
  return row ?? null;
}

export async function upsertNumberFormat(db: DbClient, scope: NumberScope, format: NumberFormat): Promise<void> {
  await db
    .insert(numberFormats)
    .values({
      ...scope,
      ...format,
    })
    .onConflictDoUpdate({
      target: [numberFormats.tenantId, numberFormats.institutionId, numberFormats.kind],
      set: {
        ...format,
        updatedAt: new Date(),
      },
    });
}

/** Previous counters kept before admission and application numbering moved into the shared table. */
async function findLegacyLastNumber(db: DbClient, scope: NumberScope, year: number): Promise<number> {
  if (year <= 0) return 0;
  if (scope.kind === "admission") {
    const row = await db.query.admissionCounters.findFirst({
      where: {
        tenantId: scope.tenantId,
        institutionId: scope.institutionId,
        year,
      },
      columns: { lastValue: true },
    });
    return row?.lastValue ?? 0;
  }
  if (scope.kind === "application") {
    const row = await db.query.applicationCounters.findFirst({
      where: {
        tenantId: scope.tenantId,
        institutionId: scope.institutionId,
        year,
      },
      columns: { lastValue: true },
    });
    return row?.lastValue ?? 0;
  }
  return 0;
}

/** The last number used in `year` (0 for numbers that never start again). */
export async function findLastNumber(db: DbClient, scope: NumberScope, year: number): Promise<number> {
  const row = await db.query.billingCounters.findFirst({
    where: { ...scope, year },
    columns: { lastValue: true },
  });
  if (row) return row.lastValue;
  return findLegacyLastNumber(db, scope, year);
}

const counterKey = [
  billingCounters.tenantId,
  billingCounters.institutionId,
  billingCounters.kind,
  billingCounters.year,
];

/** Reserves `amount` consecutive numbers and returns the first. The counter stays locked until the transaction ends. */
export async function reserveNumbers(db: DbClient, scope: NumberScope, year: number, amount: number): Promise<number> {
  const existing = await db.query.billingCounters.findFirst({
    where: { ...scope, year },
    columns: { lastValue: true },
  });
  const seed = existing
    ? 0
    : await findLegacyLastNumber(db, scope, year);
  const [row] = await db
    .insert(billingCounters)
    .values({ ...scope, year, lastValue: seed + amount })
    .onConflictDoUpdate({
      target: counterKey,
      set: { lastValue: sql`${billingCounters.lastValue} + ${amount}` },
    })
    .returning({ lastValue: billingCounters.lastValue });
  return row!.lastValue - amount + 1;
}

export async function setLastNumber(db: DbClient, scope: NumberScope, year: number, lastValue: number): Promise<void> {
  await db
    .insert(billingCounters)
    .values({ ...scope, year, lastValue })
    .onConflictDoUpdate({
      target: counterKey,
      set: { lastValue },
    });
}

/** Which of these numbers the school already used. */
export async function listUsedNumbers(
  db: DbClient,
  { tenantId, institutionId, kind }: NumberScope,
  numbers: string[],
): Promise<Set<string>> {
  if (numbers.length === 0) return new Set();
  if (kind === "invoice") {
    const rows = await db.query.invoices.findMany({
      where: {
        tenantId,
        institutionId,
        invoiceNumber: { in: numbers },
      },
      columns: { invoiceNumber: true },
    });
    return new Set(rows.map(row => row.invoiceNumber));
  }
  if (kind === "receipt") {
    const rows = await db.query.payments.findMany({
      where: {
        tenantId,
        institutionId,
        receiptNumber: { in: numbers },
      },
      columns: { receiptNumber: true },
    });
    // Set aside for a device: it may already be on a receipt that was given out.
    const reserved = await db.query.reservedReceipts.findMany({
      where: {
        tenantId,
        institutionId,
        receiptNumber: { in: numbers },
      },
      columns: { receiptNumber: true },
    });
    return new Set([
      ...rows,
      ...reserved,
    ].map(row => row.receiptNumber));
  }
  if (kind === "admission") {
    const rows = await db.query.learners.findMany({
      where: {
        tenantId,
        institutionId,
        admissionNumber: { in: numbers },
      },
      columns: { admissionNumber: true },
    });
    return new Set(rows.map(row => row.admissionNumber));
  }
  if (kind === "application") {
    const rows = await db.query.applications.findMany({
      where: {
        tenantId,
        institutionId,
        reference: { in: numbers },
      },
      columns: { reference: true },
    });
    return new Set(rows.map(row => row.reference));
  }
  return new Set();
}
