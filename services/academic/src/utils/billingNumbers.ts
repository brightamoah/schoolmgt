import type { NumberFormat, Numbering, NumberKind, saveNumberingWithTenantRequestSchema } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import type { z } from "zod";
import type { NumberScope } from "../queries/billing/numbering";
import { DEFAULT_NUMBER_FORMATS, formatDocumentNumber, numberKindSchema } from "@athena/contracts";
import {
  findLastNumber,
  findNumberFormat,
  listUsedNumbers,
  reserveNumbers,
  setLastNumber,
  upsertNumberFormat,
} from "../queries/billing/numbering";
import { releaseSchoolReceipts } from "../queries/billing/reservedReceipts";
import { billingErrors } from "./errors";

/** Numbers looked at together when some were used before, and how often. */
const WINDOW = 500;
const MAX_WINDOWS = 100;

/** The counter these numbers come from. */
function counterYear(format: NumberFormat, today: string): number {
  return format.reset === "yearly"
    ? Number(today.slice(0, 4))
    : 0;
}

async function loadFormat(db: DbClient, scope: NumberScope): Promise<NumberFormat> {
  return await findNumberFormat(db, scope) ?? DEFAULT_NUMBER_FORMATS[scope.kind];
}

/**
 * The next `amount` numbers in the school's own format. Numbers used before (or reserved in `exclude`)
 * are skipped: a school may have changed its format, imported typed numbers, or started again at a lower number.
 */
export async function takeNumbers(
  db: DbClient,
  kind: NumberKind,
  input: { tenant_id: string; institution_id: string; institution_code: string; today: string },
  amount: number,
  exclude?: ReadonlySet<string>,
): Promise<string[]> {
  if (amount <= 0) return [];
  const scope: NumberScope = { tenantId: input.tenant_id, institutionId: input.institution_id, kind };
  const format = await loadFormat(db, scope);
  const year = counterYear(format, input.today);
  const first = await reserveNumbers(db, scope, year, amount);

  const free: string[] = [];
  let next = first;
  let last = first - 1;
  for (let round = 0; free.length < amount && round < MAX_WINDOWS; round++) {
    const size = round === 0
      ? amount
      : Math.max(WINDOW, amount - free.length);
    const numbers = Array.from({ length: size }, (_, index) =>
      formatDocumentNumber(format, { code: input.institution_code, date: input.today, sequence: next + index }));
    const used = await listUsedNumbers(db, scope, numbers);
    for (const [index, number] of numbers.entries()) {
      if (free.length === amount) break;
      if (used.has(number) || exclude?.has(number)) continue;
      free.push(number);
      last = next + index;
    }
    next += size;
  }
  if (free.length < amount) throw billingErrors.numbersUsed();
  if (last !== first + amount - 1) await setLastNumber(db, scope, year, last);
  return free;
}

export async function loadNumbering(
  db: DbClient,
  input: { tenant_id: string; institution_id: string; today: string },
): Promise<Numbering> {
  const load = async (kind: NumberKind) => {
    const scope: NumberScope = { tenantId: input.tenant_id, institutionId: input.institution_id, kind };
    const format = await loadFormat(db, scope);
    return { ...format, next_number: await findLastNumber(db, scope, counterYear(format, input.today)) + 1 };
  };
  return {
    admission: await load("admission"),
    application: await load("application"),
    staff: await load("staff"),
    invoice: await load("invoice"),
    receipt: await load("receipt"),
  };
}

export async function saveNumbering(
  db: DbClient,
  input: z.output<typeof saveNumberingWithTenantRequestSchema>,
): Promise<Numbering> {
  const before = await loadNumbering(db, input);
  for (const kind of numberKindSchema.options) {
    const entry = input[kind];
    if (!entry) continue;
    const { next_number: chosen, ...format } = entry;
    const scope: NumberScope = { tenantId: input.tenant_id, institutionId: input.institution_id, kind };
    const year = counterYear(format, input.today);
    await upsertNumberFormat(db, scope, format);
    // Devices get numbers in the new format. One that is on a receipt already is still accepted.
    if (kind === "receipt" && (["pattern", "digits"] as const).some(key => format[key] !== before.receipt[key])) {
      await releaseSchoolReceipts(db, input.tenant_id, input.institution_id);
    }

    // Another counter carries on from the one in use, instead of starting at 1 in the middle of a year.
    const next = chosen ?? (year === counterYear(before[kind], input.today)
      ? null
      : before[kind].next_number);
    if (next === null) continue;
    if (chosen !== null) {
      const number = formatDocumentNumber(format, { code: input.institution_code, date: input.today, sequence: next });
      if ((await listUsedNumbers(db, scope, [number])).size > 0) throw billingErrors.numberUsed(number);
    }
    await setLastNumber(db, scope, year, next - 1);
  }
  return loadNumbering(db, input);
}
