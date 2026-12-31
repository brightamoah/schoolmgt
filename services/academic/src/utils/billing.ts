import type {
  BilledLearner,
  BillingContext,
  BillingOverview,
  BillingSummary,
  BulkDiscount,
  BulkInvoiceChange,
  BulkInvoiceRequest,
  CreateInvoiceRequest,
  FeeCategory,
  FeeStructure,
  Invoice,
  InvoiceDetail,
  IssueFeesResult,
  IssueRecipient,
  LearnerAccount,
  LearnerAudience,
  Payment,
  PaymentMethod,
  recordPaymentRequestSchema,
  SaveFeeStructureRequest,
} from "@athena/contracts";
import type { DbClient } from "@athena/database";
import type { z } from "zod";
import type { InvoiceRow, PaymentRow } from "../queries/billing/accounts";
import type { BillableLearner, FeeStructureRow } from "../queries/billing/fees";
import { invoiceState, ISSUE_PREVIEW_LIMIT, MAX_AUDIENCE_LEARNERS } from "@athena/contracts";
import { listLevels } from "../queries/academic/levels";
import { findYearHeader } from "../queries/academic/years";
import { findPeriodWithYear } from "../queries/assessment/assessments";
import {
  findBilledLearner,
  findInvoice,
  findPayment,
  findPaymentByRequest,
  insertDiscount,
  insertInvoices,
  insertPayment,
  listBilledLearnerIds,
  listInvoicesByIds,
  listLearnerInvoices,
  listLearnerPayments,
  listLearnersInvoicedAs,
  listLearnersWithCredit,
  listLongestOverdue,
  loadLedger,
  lockAccounts,
  markInvoiceCancelled,
  markPaymentReversed,
  replaceAllocations,
  setInvoiceAmounts,
  sumBilledByMonth,
  sumInvoicesByCategory,
  sumInvoicesByLevel,
  summariseInvoices,
  summariseOpenInvoices,
  summarisePayments,
} from "../queries/billing/accounts";
import {
  countIssuedByStructure,
  deleteFeeStructure,
  findFeeStructure,
  hasInvoices,
  insertFeeStructure,
  listBillableLearners,
  listFeeStructures,
  lockFeeStructure,
  replaceFeeDetails,
  updateFeeStructure,
} from "../queries/billing/fees";
import { lockReservedReceipt, markReceiptUsed } from "../queries/billing/reservedReceipts";
import { takeNumbers } from "./billingNumbers";
import { discountAmount, lastMonths, linesFor, planAllocations } from "./billingRules";
import { claimChange } from "./changes";
import { academicErrors, billingErrors, studentErrors } from "./errors";

type LearnerSummaryRow = Pick<InvoiceRow["learner"], "id" | "firstName" | "middleName" | "lastName" | "admissionNumber"> & {
  enrolments: { classGroup: { name: string } }[];
};

export function toBilledLearner(row: LearnerSummaryRow): BilledLearner {
  return {
    id: row.id,
    name: [row.firstName, row.middleName, row.lastName].filter(Boolean).join(" "),
    admission_number: row.admissionNumber,
    class_name: row.enrolments[0]?.classGroup.name ?? null,
  };
}

export function toInvoice(row: Omit<InvoiceRow, "lines">, today: string): Invoice {
  return {
    id: row.id,
    institution_id: row.institutionId,
    invoice_number: row.invoiceNumber,
    title: row.title,
    currency: row.currency,
    issued_on: row.issuedOn,
    due_on: row.dueOn,
    state: invoiceState(row, today),
    total_minor: row.totalMinor,
    paid_minor: row.paidMinor,
    balance_minor: row.status === "cancelled"
      ? 0
      : row.balanceMinor,
    cancel_reason: row.cancelReason,
    learner: toBilledLearner(row.learner),
  };
}

export function toInvoiceDetail(row: InvoiceRow, today: string): InvoiceDetail {
  return {
    ...toInvoice(row, today),
    lines: row.lines.map(line => ({
      id: line.id,
      kind: line.kind,
      category: line.category,
      description: line.description,
      amount_minor: line.amountMinor,
    })),
  };
}

export function toPayment(row: PaymentRow): Payment {
  return {
    id: row.id,
    institution_id: row.institutionId,
    receipt_number: row.receiptNumber,
    currency: row.currency,
    amount_minor: row.amountMinor,
    method: row.method,
    reference: row.reference,
    paid_by: row.paidBy,
    note: row.note,
    received_on: row.receivedOn,
    status: row.status,
    reversal_reason: row.reversalReason,
    allocations: row.allocations.map(item => ({
      invoice_number: item.invoice.invoiceNumber,
      title: item.invoice.title,
      amount_minor: item.amountMinor,
    })),
    learner: toBilledLearner(row.learner),
  };
}

function toFeeStructure(row: FeeStructureRow, invoiceCount: number): FeeStructure {
  return {
    id: row.id,
    institution_id: row.institutionId,
    academic_year_id: row.academicYearId,
    academic_period_id: row.academicPeriodId,
    period_name: row.period?.name ?? null,
    name: row.name,
    currency: row.currency,
    due_on: row.dueOn,
    level_ids: row.levels.map(level => level.levelId),
    lines: row.lines.map(line => ({
      category: line.category,
      description: line.description,
      audience: line.audience,
      amount_minor: line.amountMinor,
    })),
    invoice_count: invoiceCount,
  };
}

// ── Fee structures ──────────────────────────────────────────────────────────────────────────────

export async function loadFeeStructures(db: DbClient, tenantId: string, institutionId: string, yearId?: string) {
  const rows = await listFeeStructures(db, tenantId, institutionId, yearId);
  const counts = await countIssuedByStructure(db, tenantId, rows.map(row => row.id));
  return rows.map(row => toFeeStructure(row, counts.get(row.id) ?? 0));
}

async function checkFeeStructure(db: DbClient, tenantId: string, input: SaveFeeStructureRequest) {
  const year = await findYearHeader(db, tenantId, input.academic_year_id);
  if (!year || year.institutionId !== input.institution_id) throw academicErrors.yearNotFound();
  if (year.status === "closed") throw academicErrors.yearClosed();
  if (input.academic_period_id) {
    const period = await findPeriodWithYear(db, tenantId, input.academic_period_id);
    if (!period || period.academicYearId !== year.id) throw academicErrors.periodNotFound();
  }
  if (input.level_ids.length > 0) {
    const known = new Set((await listLevels(db, tenantId, input.institution_id)).map(level => level.id));
    if (input.level_ids.some(id => !known.has(id))) throw academicErrors.levelNotFound();
  }
}

export async function saveFeeStructure(
  db: DbClient,
  id: string | null,
  input: SaveFeeStructureRequest & BillingContext,
): Promise<FeeStructure> {
  const tenantId = input.tenant_id;
  await checkFeeStructure(db, tenantId, input);
  const values = {
    academicYearId: input.academic_year_id,
    academicPeriodId: input.academic_period_id,
    name: input.name,
    currency: input.currency,
    dueOn: input.due_on,
  };
  let savedId = id;
  if (savedId) {
    await requireEditableFees(db, tenantId, savedId, input.institution_id);
    await updateFeeStructure(db, tenantId, savedId, values);
  }
  else {
    const created = await insertFeeStructure(db, {
      ...values,
      tenantId,
      institutionId: input.institution_id,
      createdBy: input.actor_user_id,
    });
    savedId = created.id;
  }
  await replaceFeeDetails(db, tenantId, savedId, input.level_ids, input.lines);
  return toFeeStructure((await findFeeStructure(db, tenantId, savedId))!, 0);
}

/** Fees that were ever invoiced stay as they were billed. */
async function requireEditableFees(db: DbClient, tenantId: string, id: string, institutionId: string) {
  await lockFeeStructure(db, tenantId, id);
  const row = await findFeeStructure(db, tenantId, id);
  if (!row || row.institutionId !== institutionId) throw billingErrors.feesNotFound();
  if (await hasInvoices(db, tenantId, id)) throw billingErrors.feesInvoiced();
}

export async function removeFeeStructure(db: DbClient, tenantId: string, id: string, institutionId: string) {
  await requireEditableFees(db, tenantId, id, institutionId);
  await deleteFeeStructure(db, tenantId, id);
}

type BillingItem = { learner: BillableLearner; lines: ChargeLine[] };
type ChargeLine = { category: FeeCategory; description: string; amountMinor: number };
type BillingBatch = {
  title: string;
  currency: string;
  dueOn: string;
  feeStructureId?: string;
  academicYearId?: string;
};

function sumLines(lines: ChargeLine[]): number {
  return lines.reduce((sum, line) => sum + line.amountMinor, 0);
}

function requireAudienceSize(learners: BillableLearner[]) {
  if (learners.length > MAX_AUDIENCE_LEARNERS) throw billingErrors.audienceTooLarge();
}

/** Splits an audience into who will be billed, who already was and whom nothing applies to. */
function planBilling(
  candidates: BillableLearner[],
  billed: ReadonlySet<string>,
  linesOf: (learner: BillableLearner) => ChargeLine[],
  currency: string,
  preview: boolean,
): { due: BillingItem[]; result: IssueFeesResult } {
  const due: BillingItem[] = [];
  const recipients: IssueRecipient[] = [];
  let alreadyBilled = 0;
  let notApplicable = 0;
  for (const learner of candidates) {
    const lines = billed.has(learner.id)
      ? []
      : linesOf(learner);
    const status = billed.has(learner.id)
      ? "already_billed" as const
      : lines.length === 0
        ? "not_applicable" as const
        : "due" as const;
    if (status === "due") due.push({ learner, lines });
    else if (status === "already_billed") alreadyBilled++;
    else notApplicable++;
    if (preview && recipients.length < ISSUE_PREVIEW_LIMIT) {
      const { id, name, admission_number, class_name } = toBilledLearner(learner);
      recipients.push({
        id,
        name,
        admission_number,
        class_name,
        status,
        total_minor: sumLines(lines),
      });
    }
  }
  return {
    due,
    result: {
      issued: due.length,
      already_billed: alreadyBilled,
      not_applicable: notApplicable,
      total_minor: due.reduce((sum, item) => sum + sumLines(item.lines), 0),
      currency,
      recipients,
    },
  };
}

/** Writes one invoice per learner. The accounts are already locked. */
async function issueBatch(
  db: DbClient,
  due: BillingItem[],
  batch: BillingBatch,
  input: BillingContext & { institution_id: string },
) {
  if (due.length === 0) return;
  const tenantId = input.tenant_id;
  const numbers = await takeNumbers(db, "invoice", input, due.length);
  await insertInvoices(db, due.map((item, index) => ({
    values: {
      tenantId,
      institutionId: input.institution_id,
      learnerId: item.learner.id,
      feeStructureId: batch.feeStructureId,
      academicYearId: batch.academicYearId,
      invoiceNumber: numbers[index]!,
      title: batch.title,
      currency: batch.currency,
      issuedOn: input.today,
      // Learners who join late get until today at the earliest.
      dueOn: batch.dueOn < input.today
        ? input.today
        : batch.dueOn,
      totalMinor: sumLines(item.lines),
      issuedBy: input.actor_user_id,
    },
    lines: item.lines.map(line => ({
      tenantId,
      category: line.category,
      description: line.description,
      amountMinor: line.amountMinor,
      createdBy: input.actor_user_id,
    })),
  })));
  for (const learnerId of await listLearnersWithCredit(db, tenantId, due.map(item => item.learner.id))) {
    await settle(db, tenantId, learnerId, batch.currency);
  }
}

/** Bills every matching learner who has no invoice from these fees yet. Safe to run again. */
export async function issueFees(
  db: DbClient,
  id: string,
  input: BillingContext & { institution_id: string; dry_run: boolean; audience?: LearnerAudience | undefined },
): Promise<IssueFeesResult> {
  const tenantId = input.tenant_id;
  await lockFeeStructure(db, tenantId, id);
  const fees = await findFeeStructure(db, tenantId, id);
  if (!fees || fees.institutionId !== input.institution_id) throw billingErrors.feesNotFound();
  const year = await findYearHeader(db, tenantId, fees.academicYearId);
  if (year?.status === "closed") throw academicErrors.yearClosed();

  const candidates = await listBillableLearners(db, tenantId, {
    institutionId: fees.institutionId,
    academicYearId: fees.academicYearId,
    levelIds: fees.levels.map(level => level.levelId),
    ...(input.audience
      ? { audience: input.audience }
      : {}),
  });
  requireAudienceSize(candidates);
  const { due, result } = planBilling(
    candidates,
    await listBilledLearnerIds(db, tenantId, id),
    learner => linesFor(fees.lines, learner.residency),
    fees.currency,
    input.dry_run,
  );
  if (input.dry_run || due.length === 0) return result;

  await lockAccounts(db, tenantId, due.map(item => item.learner.id));
  await issueBatch(db, due, {
    title: fees.name,
    currency: fees.currency,
    dueOn: fees.dueOn,
    feeStructureId: fees.id,
    academicYearId: fees.academicYearId,
  }, input);
  return result;
}

/** The same invoice for everyone in an audience. */
export async function issueBulkInvoices(db: DbClient, input: BulkInvoiceRequest & BillingContext): Promise<IssueFeesResult> {
  const tenantId = input.tenant_id;
  if (input.due_on < input.today) throw billingErrors.dueDatePast();
  const candidates = await listBillableLearners(db, tenantId, {
    institutionId: input.institution_id,
    audience: input.audience,
  });
  requireAudienceSize(candidates);
  const learnerIds = candidates.map(learner => learner.id);
  // Locked before looking for earlier invoices, so pressing the button twice bills nobody twice.
  if (!input.dry_run) await lockAccounts(db, tenantId, learnerIds);
  const billed = input.skip_repeated
    ? await listLearnersInvoicedAs(db, tenantId, learnerIds, input.title)
    : new Set<string>();
  const lines = input.lines.map(line => ({
    audience: line.audience,
    category: line.category,
    description: line.description,
    amountMinor: line.amount_minor,
  }));
  const { due, result } = planBilling(
    candidates,
    billed,
    learner => linesFor(lines, learner.residency),
    input.currency,
    input.dry_run,
  );
  if (!input.dry_run) {
    await issueBatch(db, due, { title: input.title, currency: input.currency, dueOn: input.due_on }, input);
  }
  return result;
}

/** One invoice with its lines, after a change. */
export async function loadInvoice(db: DbClient, tenantId: string, id: string, today: string): Promise<InvoiceDetail> {
  const row = await findInvoice(db, tenantId, id);
  if (!row) throw billingErrors.invoiceNotFound();
  return toInvoiceDetail(row, today);
}

// ── Accounts ────────────────────────────────────────────────────────────────────────────────────

/**
 * Brings a learner's allocations and paid amounts in line with their open invoices and recorded
 * payments. Call it with the account locked, after every change. `totals` carries new invoice
 * totals (discounts) and `excluded` an invoice about to be cancelled.
 */
async function settle(
  db: DbClient,
  tenantId: string,
  learnerId: string,
  currency: string,
  change: { totals?: Map<string, number>; excluded?: string } = {},
) {
  const ledger = await loadLedger(db, tenantId, learnerId, currency);
  const open = ledger.invoices
    .filter(invoice => invoice.id !== change.excluded)
    .map(invoice => ({ ...invoice, nextTotal: change.totals?.get(invoice.id) ?? invoice.totalMinor }));
  const plan = planAllocations(
    open.map(invoice => ({ id: invoice.id, totalMinor: invoice.nextTotal, dueOn: invoice.dueOn })),
    ledger.payments.filter(payment => payment.status === "recorded"),
    ledger.payments.flatMap(payment => payment.allocations),
  );
  await replaceAllocations(db, tenantId, ledger.payments.map(payment => payment.id), plan);

  const paid = new Map<string, number>();
  for (const item of plan) paid.set(item.invoiceId, (paid.get(item.invoiceId) ?? 0) + item.amountMinor);
  for (const invoice of open) {
    const nextPaid = paid.get(invoice.id) ?? 0;
    if (nextPaid !== invoice.paidMinor || invoice.nextTotal !== invoice.totalMinor) {
      await setInvoiceAmounts(db, tenantId, invoice.id, invoice.nextTotal, nextPaid);
    }
  }
}

async function lockAccount(db: DbClient, tenantId: string, learnerId: string, institutionId: string) {
  const [learner] = await lockAccounts(db, tenantId, [learnerId]);
  if (!learner || learner.institutionId !== institutionId) throw studentErrors.learnerNotFound();
}

export async function createInvoice(db: DbClient, input: CreateInvoiceRequest & BillingContext): Promise<string> {
  const tenantId = input.tenant_id;
  if (input.due_on < input.today) throw billingErrors.dueDatePast();
  await lockAccount(db, tenantId, input.learner_id, input.institution_id);
  const [number] = await takeNumbers(db, "invoice", input, 1);
  const [id] = await insertInvoices(db, [
    {
      values: {
        ...(input.id && { id: input.id }),
        tenantId,
        institutionId: input.institution_id,
        learnerId: input.learner_id,
        invoiceNumber: number!,
        title: input.title,
        currency: input.currency,
        issuedOn: input.today,
        dueOn: input.due_on,
        totalMinor: input.lines.reduce((sum, line) => sum + line.amount_minor, 0),
        issuedBy: input.actor_user_id,
      },
      lines: input.lines.map(line => ({
        tenantId,
        category: line.category,
        description: line.description,
        amountMinor: line.amount_minor,
        createdBy: input.actor_user_id,
      })),
    },
  ]);
  await settle(db, tenantId, input.learner_id, input.currency);
  return id!;
}

/** Locks the account, then reads the invoice again so the change works on current amounts. */
async function lockInvoice(db: DbClient, tenantId: string, id: string, institutionId: string) {
  const found = await findInvoice(db, tenantId, id);
  if (!found || found.institutionId !== institutionId) throw billingErrors.invoiceNotFound();
  await lockAccount(db, tenantId, found.learnerId, institutionId);
  const invoice = (await findInvoice(db, tenantId, id))!;
  if (invoice.status === "cancelled") throw billingErrors.invoiceCancelled();
  return invoice;
}

/** Cancels an invoice. Money already paid on it moves to other invoices or becomes credit. */
export async function cancelInvoice(
  db: DbClient,
  id: string,
  input: BillingContext & { institution_id: string; reason: string },
) {
  const invoice = await lockInvoice(db, input.tenant_id, id, input.institution_id);
  await settle(db, input.tenant_id, invoice.learnerId, invoice.currency, { excluded: id });
  await markInvoiceCancelled(db, input.tenant_id, id, input.actor_user_id, input.reason);
}

export async function discountInvoice(
  db: DbClient,
  id: string,
  input: BillingContext & { institution_id: string; amount_minor: number; reason: string },
) {
  const invoice = await lockInvoice(db, input.tenant_id, id, input.institution_id);
  if (input.amount_minor > invoice.totalMinor) throw billingErrors.discountTooLarge();
  await insertDiscount(db, {
    tenantId: input.tenant_id,
    invoiceId: id,
    kind: "discount",
    category: "other",
    description: input.reason,
    amountMinor: input.amount_minor,
    createdBy: input.actor_user_id,
  });
  await settle(db, input.tenant_id, invoice.learnerId, invoice.currency, {
    totals: new Map([
      [id, invoice.totalMinor - input.amount_minor],
    ]),
  });
}

/** Locks every account of the invoices, then reads the invoices again so the change works on current amounts. */
async function lockInvoices(db: DbClient, tenantId: string, institutionId: string, ids: string[]) {
  const found = await listInvoicesByIds(db, tenantId, institutionId, ids);
  await lockAccounts(db, tenantId, [
    ...new Set(found.map(invoice => invoice.learnerId)),
  ]);
  const rows = await listInvoicesByIds(db, tenantId, institutionId, ids);
  return rows.filter(invoice => invoice.status === "issued");
}

/** Cancels many invoices, for example ones issued by mistake. Those already cancelled are skipped. */
export async function cancelInvoices(
  db: DbClient,
  input: BillingContext & { institution_id: string; invoice_ids: string[]; reason: string },
): Promise<BulkInvoiceChange> {
  const tenantId = input.tenant_id;
  const open = await lockInvoices(db, tenantId, input.institution_id, input.invoice_ids);
  for (const invoice of open) {
    await settle(db, tenantId, invoice.learnerId, invoice.currency, { excluded: invoice.id });
    await markInvoiceCancelled(db, tenantId, invoice.id, input.actor_user_id, input.reason);
  }
  return { changed: open.length, skipped: input.invoice_ids.length - open.length };
}

/** Gives many invoices a discount. One that is smaller than the discount is skipped, never rounded down. */
export async function discountInvoices(
  db: DbClient,
  input: BillingContext & { institution_id: string; invoice_ids: string[]; discount: BulkDiscount; reason: string },
): Promise<BulkInvoiceChange> {
  const tenantId = input.tenant_id;
  let changed = 0;
  for (const invoice of await lockInvoices(db, tenantId, input.institution_id, input.invoice_ids)) {
    const amount = discountAmount(input.discount, invoice.totalMinor);
    if (amount <= 0 || amount > invoice.totalMinor) continue;
    await insertDiscount(db, {
      tenantId,
      invoiceId: invoice.id,
      kind: "discount",
      category: "other",
      description: input.reason,
      amountMinor: amount,
      createdBy: input.actor_user_id,
    });
    await settle(db, tenantId, invoice.learnerId, invoice.currency, {
      totals: new Map([
        [invoice.id, invoice.totalMinor - amount],
      ]),
    });
    changed++;
  }
  return { changed, skipped: input.invoice_ids.length - changed };
}

export async function recordPayment(
  db: DbClient,
  input: z.output<typeof recordPaymentRequestSchema> & BillingContext,
): Promise<{ data: Payment; repeated: boolean }> {
  const tenantId = input.tenant_id;
  if (input.received_on > input.today) throw billingErrors.paymentInFuture();
  await lockAccount(db, tenantId, input.learner_id, input.institution_id);
  if (input.change) {
    await claimChange(db, tenantId, "payment", input.change, { userId: input.actor_user_id, target: input.request_id });
  }

  // Also when the change itself is new: a payment is only ever recorded once per form.
  const repeated = await findPaymentByRequest(db, tenantId, input.request_id);
  if (repeated) {
    return {
      data: samePayment(repeated, input),
      repeated: true,
    };
  }

  // Already on the receipt the payer holds. The money counts either way, so an unknown number gets a new one.
  const reserved = input.receipt_number
    ? await lockReservedReceipt(db, {
        tenantId,
        institutionId: input.institution_id,
        reservedBy: input.actor_user_id,
        receiptNumber: input.receipt_number,
      })
    : null;
  const [number] = reserved
    ? [input.receipt_number]
    : await takeNumbers(db, "receipt", input, 1);
  const created = await insertPayment(db, {
    tenantId,
    institutionId: input.institution_id,
    learnerId: input.learner_id,
    receiptNumber: number!,
    requestId: input.request_id,
    currency: input.currency,
    amountMinor: input.amount_minor,
    method: input.method,
    reference: input.reference,
    paidBy: input.paid_by,
    note: input.note,
    receivedOn: input.received_on,
    receivedBy: input.actor_user_id,
  });
  // The same request id was used for another learner at the same moment.
  if (!created) throw billingErrors.paymentRepeated();
  if (reserved) await markReceiptUsed(db, tenantId, reserved.id, created.id);
  await settle(db, tenantId, input.learner_id, input.currency);
  return {
    data: toPayment((await findPayment(db, tenantId, created.id))!),
    repeated: false,
  };
}

function samePayment(row: PaymentRow, input: { learner_id: string; amount_minor: number }): Payment {
  if (row.learnerId !== input.learner_id || row.amountMinor !== input.amount_minor) throw billingErrors.paymentRepeated();
  return toPayment(row);
}

/** Reverses a payment recorded by mistake; the invoices it settled are owed again. */
export async function reversePayment(
  db: DbClient,
  id: string,
  input: BillingContext & { institution_id: string; reason: string },
): Promise<Payment> {
  const found = await findPayment(db, input.tenant_id, id);
  if (!found || found.institutionId !== input.institution_id) throw billingErrors.paymentNotFound();
  await lockAccount(db, input.tenant_id, found.learnerId, input.institution_id);
  if (!await markPaymentReversed(db, input.tenant_id, id, input.actor_user_id, input.reason)) {
    throw billingErrors.paymentReversed();
  }
  await settle(db, input.tenant_id, found.learnerId, found.currency);
  return toPayment((await findPayment(db, input.tenant_id, id))!);
}

export async function loadLearnerAccount(
  db: DbClient,
  tenantId: string,
  learnerId: string,
  query: { institution_id: string; currency: string; today: string },
): Promise<LearnerAccount> {
  const learner = await findBilledLearner(db, tenantId, learnerId);
  if (!learner || learner.institutionId !== query.institution_id) throw studentErrors.learnerNotFound();
  const invoiceRows = await listLearnerInvoices(db, tenantId, learnerId);
  const paymentRows = await listLearnerPayments(db, tenantId, learnerId);

  const invoices = invoiceRows.map(row => toInvoiceDetail(row, query.today));
  const payments = paymentRows.map(toPayment);
  const issued = invoices.filter(invoice => invoice.state !== "cancelled" && invoice.currency === query.currency);
  const received = payments.filter(payment => payment.status === "recorded" && payment.currency === query.currency);
  const total = (values: number[]) => values.reduce((sum, value) => sum + value, 0);
  const paid = total(received.map(payment => payment.amount_minor));

  return {
    learner: toBilledLearner(learner),
    currency: query.currency,
    billed_minor: total(issued.map(invoice => invoice.total_minor)),
    paid_minor: paid,
    owed_minor: total(issued.map(invoice => invoice.balance_minor)),
    overdue_minor: total(issued.filter(invoice => invoice.state === "overdue").map(invoice => invoice.balance_minor)),
    credit_minor: paid - total(issued.map(invoice => invoice.paid_minor)),
    invoices,
    payments,
  };
}

export async function loadBillingSummary(
  db: DbClient,
  tenantId: string,
  query: { institution_id: string; currency: string; today: string },
): Promise<BillingSummary> {
  const invoiceTotals = await summariseInvoices(db, tenantId, query.institution_id, query.currency, query.today);
  const received = await summarisePayments(db, tenantId, query.institution_id, query.currency);
  const byMonth = new Map<string, number>();
  const byMethod = new Map<PaymentMethod, number>();
  for (const row of received) {
    const amount = Number(row.amount ?? 0);
    byMonth.set(row.month, (byMonth.get(row.month) ?? 0) + amount);
    byMethod.set(row.method, (byMethod.get(row.method) ?? 0) + amount);
  }
  return {
    currency: query.currency,
    billed_minor: Number(invoiceTotals?.billed ?? 0),
    collected_minor: [
      ...byMonth.values(),
    ].reduce((sum, value) => sum + value, 0),
    owed_minor: Number(invoiceTotals?.owed ?? 0),
    overdue_minor: Number(invoiceTotals?.overdue ?? 0),
    learners_owing: invoiceTotals?.learnersOwing ?? 0,
    by_month: lastMonths(query.today).map(month => ({ month, amount_minor: byMonth.get(month) ?? 0 })),
    by_method: [...byMethod]
      .map(([method, amount]) => ({ method, amount_minor: amount }))
      .sort((a, b) => b.amount_minor - a.amount_minor),
  };
}

const LONGEST_OVERDUE = 6;

/** Everything on the fees overview, read in one transaction. */
export async function loadBillingOverview(
  db: DbClient,
  tenantId: string,
  query: { institution_id: string; currency: string; today: string },
): Promise<BillingOverview> {
  const { institution_id: institutionId, currency, today } = query;
  const months = lastMonths(today);
  const summary = await loadBillingSummary(db, tenantId, query);
  const billed = await sumBilledByMonth(db, tenantId, institutionId, currency, months[0]!);
  const levels = await sumInvoicesByLevel(db, tenantId, institutionId, currency);
  const categories = await sumInvoicesByCategory(db, tenantId, institutionId, currency);
  const open = await summariseOpenInvoices(db, tenantId, institutionId, currency, today);
  const overdue = await listLongestOverdue(db, tenantId, institutionId, today, LONGEST_OVERDUE);
  const billedIn = new Map(billed.map(row => [
    row.month,
    Number(row.amount ?? 0),
  ]));

  return {
    summary,
    billed_by_month: months.map(month => ({ month, amount_minor: billedIn.get(month) ?? 0 })),
    by_level: levels.map(row => ({
      level_id: row.levelId,
      level: row.level,
      paid_minor: Number(row.paid ?? 0),
      owed_minor: Number(row.owed ?? 0),
    })),
    by_category: categories
      .map(row => ({
        category: row.category,
        amount_minor: Math.max(0, Number(row.amount)),
      }))
      .filter(row => row.amount_minor > 0)
      .sort((a, b) => b.amount_minor - a.amount_minor),
    by_age: [
      {
        age: "not_due",
        amount_minor: Number(open.notDue ?? 0),
      },
      {
        age: "up_to_30",
        amount_minor: Number(open.upTo30 ?? 0),
      },
      {
        age: "up_to_60",
        amount_minor: Number(open.upTo60 ?? 0),
      },
      {
        age: "over_60",
        amount_minor: Number(open.over60 ?? 0),
      },
    ],
    by_state: [
      { state: "unpaid", count: open.unpaid },
      { state: "part_paid", count: open.partPaid },
      { state: "paid", count: open.paid },
    ],
    overdue: overdue.map(row => toInvoice(row, today)),
  };
}
