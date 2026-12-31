import type { BillingContext, HeldReceipts, UnusedReceipts } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import type { DeviceScope } from "../queries/billing/reservedReceipts";
import { DEFAULT_NUMBER_FORMATS, receiptFits, RECEIPTS_PER_DEVICE, receiptValidity } from "@athena/contracts";
import { findNumberFormat } from "../queries/billing/numbering";
import {
  insertReservedReceipts,
  listHeldReceipts,
  listUnusedReceipts,
  releaseReceipts,
} from "../queries/billing/reservedReceipts";
import { takeNumbers } from "./billingNumbers";

type DeviceInput = BillingContext & { institution_id: string; device_id: string; in_use: string[] };

function scopeOf(input: DeviceInput): DeviceScope {
  return {
    tenantId: input.tenant_id,
    institutionId: input.institution_id,
    reservedBy: input.actor_user_id,
    deviceId: input.device_id,
  };
}

/**
 * Fills a device up to `RECEIPTS_PER_DEVICE` numbers and answers with all of them, so asking again after a lost
 * answer gives the same numbers instead of more. Numbers of a year or month that has passed are given back.
 */
export async function reserveReceipts(db: DbClient, input: DeviceInput): Promise<{ data: HeldReceipts; added: number }> {
  const scope = scopeOf(input);
  const format = await findNumberFormat(db, { tenantId: scope.tenantId, institutionId: scope.institutionId, kind: "receipt" })
    ?? DEFAULT_NUMBER_FORMATS.receipt;
  const validity = receiptValidity(format);
  const used = new Set(input.in_use);
  const waiting = (await listHeldReceipts(db, scope)).filter(row => !used.has(row.receiptNumber));
  const fits = waiting.filter(row => receiptFits(validity, row.reservedOn, input.today));
  await releaseReceipts(db, scope.tenantId, waiting.filter(row => !fits.includes(row)).map(row => row.id));

  const added = await takeNumbers(db, "receipt", input, RECEIPTS_PER_DEVICE - fits.length);
  await insertReservedReceipts(db, added.map(receiptNumber => ({
    ...scope,
    receiptNumber,
    reservedOn: input.today,
  })));
  return {
    data: {
      institution_id: scope.institutionId,
      validity,
      numbers: [
        ...fits.map(row => ({ number: row.receiptNumber, reserved_on: row.reservedOn })),
        ...added.map(number => ({ number, reserved_on: input.today })),
      ],
    },
    added: added.length,
  };
}

/** The device stops collecting without internet. Numbers on receipts that still have to be sent stay with it. */
export async function giveBackReceipts(db: DbClient, input: DeviceInput): Promise<{ released: number }> {
  const used = new Set(input.in_use);
  const unused = (await listHeldReceipts(db, scopeOf(input))).filter(row => !used.has(row.receiptNumber));
  await releaseReceipts(db, input.tenant_id, unused.map(row => row.id));
  return { released: unused.length };
}

export async function loadUnusedReceipts(db: DbClient, tenantId: string, institutionId: string): Promise<UnusedReceipts> {
  const rows = await listUnusedReceipts(db, tenantId, institutionId);
  const groups = Map.groupBy(rows, row =>
    [
      row.reservedBy,
      row.deviceId,
      row.reservedOn,
      row.releasedAt === null,
    ].join(" "));
  return [
    ...groups.values(),
  ].map(([first, ...others]) => ({
    user_id: first!.reservedBy,
    device_id: first!.deviceId,
    reserved_on: first!.reservedOn,
    state: first!.releasedAt
      ? "released"
      : "held",
    numbers: [first!, ...others].map(row => row.receiptNumber).reverse(),
  }));
}
