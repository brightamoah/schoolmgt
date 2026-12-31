import type { BillingBreakdownWithTenantQuery, InvoiceFilter, InvoiceListWithTenantQuery, PaymentListWithTenantQuery } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import type { SQL } from "drizzle-orm";
import type { Allocation } from "../../utils/billingRules";
import {
  classGroups,
  educationLevels,
  enrolments,
  invoiceLines,
  invoices,
  learners,
  paymentAllocations,
  payments,
} from "@athena/database";
import { and, count, countDistinct, desc, eq, exists, gt, gte, ilike, inArray, lt, lte, ne, or, sql, sum } from "drizzle-orm";

const learnerSummary = {
  columns: {
    id: true,
    firstName: true,
    middleName: true,
    lastName: true,
    admissionNumber: true,
  },
  with: {
    enrolments: {
      where: { status: "active" },
      columns: { id: true },
      with: {
        classGroup: {
          columns: { name: true },
        },
      },
      orderBy: { enrolledOn: "desc" },
      limit: 1,
    },
  },
} as const;

const paymentWith = {
  learner: learnerSummary,
  allocations: {
    columns: { amountMinor: true },
    with: {
      invoice: {
        columns: { invoiceNumber: true, title: true },
      },
    },
  },
} as const;

/**
 * Locks learners' accounts for the rest of the transaction, in id order so two bulk jobs cannot
 * deadlock. Every change to invoices, payments or allocations takes this lock first.
 */
export async function lockAccounts(db: DbClient, tenantId: string, learnerIds: string[]) {
  if (learnerIds.length === 0) return [];
  return db
    .select({ id: learners.id, institutionId: learners.institutionId })
    .from(learners)
    .where(and(eq(learners.tenantId, tenantId), inArray(learners.id, learnerIds)))
    .orderBy(learners.id)
    .for("update");
}

/** Learners (of `learnerIds`) already billed from the fees. */
export async function listBilledLearnerIds(db: DbClient, tenantId: string, feeStructureId: string) {
  const rows = await db.query.invoices.findMany({
    where: { tenantId, feeStructureId, status: "issued" },
    columns: { learnerId: true },
  });
  return new Set(rows.map(row => row.learnerId));
}

/** Learners (of `learnerIds`) who already have an invoice with this title that was not cancelled. */
export async function listLearnersInvoicedAs(db: DbClient, tenantId: string, learnerIds: string[], title: string) {
  if (learnerIds.length === 0) return new Set<string>();
  const rows = await db
    .selectDistinct({ learnerId: invoices.learnerId })
    .from(invoices)
    .where(and(
      eq(invoices.tenantId, tenantId),
      inArray(invoices.learnerId, learnerIds),
      eq(invoices.status, "issued"),
      eq(sql`lower(${invoices.title})`, title.toLowerCase()),
    ));
  return new Set(rows.map(row => row.learnerId));
}

/** Who and how much, for a change to many invoices. */
export async function listInvoicesByIds(db: DbClient, tenantId: string, institutionId: string, ids: string[]) {
  return db.query.invoices.findMany({
    where: {
      tenantId,
      institutionId,
      id: { in: ids },
    },
    columns: {
      id: true,
      learnerId: true,
      currency: true,
      status: true,
      totalMinor: true,
    },
    orderBy: { learnerId: "asc", id: "asc" },
  });
}

type NewLine = typeof invoiceLines.$inferInsert;
export type NewInvoice = { values: typeof invoices.$inferInsert; lines: Omit<NewLine, "invoiceId">[] };

/**
 * Inserts invoices with their lines and returns the ids in the same order. Works in batches, well
 * below PostgreSQL's limit of 65,535 parameters per statement.
 */
export async function insertInvoices(db: DbClient, items: NewInvoice[]): Promise<string[]> {
  const size = 1000;
  const ids = new Map<string, string>();
  for (let start = 0; start < items.length; start += size) {
    const rows = await db
      .insert(invoices)
      .values(items.slice(start, start + size).map(item => item.values))
      .returning({ id: invoices.id, number: invoices.invoiceNumber });
    for (const row of rows) ids.set(row.number, row.id);
  }
  const lines = items.flatMap(item =>
    item.lines.map(line => ({
      ...line,
      invoiceId: ids.get(item.values.invoiceNumber)!,
    })));
  for (let start = 0; start < lines.length; start += size) {
    await db.insert(invoiceLines).values(lines.slice(start, start + size));
  }
  return items.map(item => ids.get(item.values.invoiceNumber)!);
}

export async function insertDiscount(db: DbClient, line: NewLine) {
  await db.insert(invoiceLines).values(line);
}

export async function findInvoice(db: DbClient, tenantId: string, id: string) {
  const row = await db.query.invoices.findFirst({
    where: { tenantId, id },
    with: {
      learner: learnerSummary,
      lines: {
        orderBy: { id: "asc" },
      },
    },
  });
  return row ?? null;
}

export type InvoiceRow = NonNullable<Awaited<ReturnType<typeof findInvoice>>>;

export async function listLearnerInvoices(db: DbClient, tenantId: string, learnerId: string) {
  return db.query.invoices.findMany({
    where: { tenantId, learnerId },
    with: {
      learner: learnerSummary,
      lines: {
        orderBy: { id: "asc" },
      },
    },
    orderBy: { dueOn: "desc", id: "desc" },
    limit: 500,
  });
}

/** Paid and total move together so the row never breaks its own checks. */
export async function setInvoiceAmounts(db: DbClient, tenantId: string, id: string, totalMinor: number, paidMinor: number) {
  await db
    .update(invoices)
    .set({ totalMinor, paidMinor })
    .where(and(eq(invoices.tenantId, tenantId), eq(invoices.id, id)));
}

export async function markInvoiceCancelled(db: DbClient, tenantId: string, id: string, userId: string, reason: string) {
  await db
    .update(invoices)
    .set({
      status: "cancelled",
      paidMinor: 0,
      cancelledAt: new Date(),
      cancelledBy: userId,
      cancelReason: reason,
    })
    .where(and(eq(invoices.tenantId, tenantId), eq(invoices.id, id), eq(invoices.status, "issued")));
}

/** What `planAllocations` needs for one learner and currency. */
export async function loadLedger(db: DbClient, tenantId: string, learnerId: string, currency: string) {
  const open = await db.query.invoices.findMany({
    where: {
      tenantId,
      learnerId,
      currency,
      status: "issued",
    },
    columns: {
      id: true,
      totalMinor: true,
      paidMinor: true,
      dueOn: true,
    },
  });
  const received = await db.query.payments.findMany({
    where: { tenantId, learnerId, currency },
    columns: {
      id: true,
      amountMinor: true,
      receivedOn: true,
      status: true,
    },
    with: {
      allocations: {
        columns: { paymentId: true, invoiceId: true, amountMinor: true },
      },
    },
  });
  return { invoices: open, payments: received };
}

export async function replaceAllocations(db: DbClient, tenantId: string, paymentIds: string[], plan: Allocation[]) {
  if (paymentIds.length > 0) {
    await db
      .delete(paymentAllocations)
      .where(and(eq(paymentAllocations.tenantId, tenantId), inArray(paymentAllocations.paymentId, paymentIds)));
  }
  if (plan.length > 0) await db.insert(paymentAllocations).values(plan.map(item => ({ ...item, tenantId })));
}

/** Learners (of `learnerIds`) with money received that no invoice uses yet. */
export async function listLearnersWithCredit(db: DbClient, tenantId: string, learnerIds: string[]) {
  if (learnerIds.length === 0) return [];
  const used = db
    .select({ total: sql<number>`coalesce(sum(${paymentAllocations.amountMinor}), 0)` })
    .from(paymentAllocations)
    .where(eq(paymentAllocations.paymentId, payments.id));
  const rows = await db
    .selectDistinct({ learnerId: payments.learnerId })
    .from(payments)
    .where(and(
      eq(payments.tenantId, tenantId),
      inArray(payments.learnerId, learnerIds),
      eq(payments.status, "recorded"),
      gt(payments.amountMinor, sql`(${used})`),
    ));
  return rows.map(row => row.learnerId);
}

export async function insertPayment(db: DbClient, values: typeof payments.$inferInsert) {
  const [row] = await db
    .insert(payments)
    .values(values)
    .onConflictDoNothing({
      target: [payments.tenantId, payments.requestId],
    })
    .returning({ id: payments.id });
  return row ?? null;
}

export async function findPaymentByRequest(db: DbClient, tenantId: string, requestId: string) {
  const row = await db.query.payments.findFirst({
    where: { tenantId, requestId },
    with: paymentWith,
  });
  return row ?? null;
}

export async function findPayment(db: DbClient, tenantId: string, id: string) {
  const row = await db.query.payments.findFirst({
    where: { tenantId, id },
    with: paymentWith,
  });
  return row ?? null;
}

export type PaymentRow = NonNullable<Awaited<ReturnType<typeof findPayment>>>;

/** Returns false when someone else reversed it first. */
export async function markPaymentReversed(db: DbClient, tenantId: string, id: string, userId: string, reason: string) {
  const rows = await db
    .update(payments)
    .set({
      status: "reversed",
      reversedAt: new Date(),
      reversedBy: userId,
      reversalReason: reason,
    })
    .where(and(eq(payments.tenantId, tenantId), eq(payments.id, id), eq(payments.status, "recorded")))
    .returning({ id: payments.id });
  return rows.length > 0;
}

export async function listLearnerPayments(db: DbClient, tenantId: string, learnerId: string) {
  return db.query.payments.findMany({
    where: { tenantId, learnerId },
    with: paymentWith,
    orderBy: { receivedOn: "desc", id: "desc" },
    limit: 500,
  });
}

export async function findBilledLearner(db: DbClient, tenantId: string, learnerId: string) {
  const row = await db.query.learners.findFirst({
    where: { tenantId, id: learnerId },
    columns: { ...learnerSummary.columns, institutionId: true },
    with: learnerSummary.with,
  });
  return row ?? null;
}

function likePattern(search: string) {
  return `%${search.replace(/[\\%_]/g, character => `\\${character}`)}%`;
}

function learnerMatches(search: string) {
  const pattern = likePattern(search);
  return or(
    ilike(learners.admissionNumber, pattern),
    ilike(sql`${learners.firstName} || ' ' || ${learners.lastName}`, pattern),
    ilike(sql`${learners.lastName} || ' ' || ${learners.firstName}`, pattern),
  );
}

function stateCondition(state: InvoiceFilter, today: string) {
  switch (state) {
    case "open":
      return and(eq(invoices.status, "issued"), gt(invoices.balanceMinor, 0));
    case "overdue":
      return and(eq(invoices.status, "issued"), gt(invoices.balanceMinor, 0), lt(invoices.dueOn, today));
    case "paid":
      return and(eq(invoices.status, "issued"), eq(invoices.balanceMinor, 0));
    case "cancelled":
      return eq(invoices.status, "cancelled");
    default:
      return undefined;
  }
}

/**
 * One page of invoices. The page's ids come from the query builder, because the same condition
 * also has to produce the total; the rows are then read with the relational API.
 */
export async function pageInvoices(
  db: DbClient,
  query: InvoiceListWithTenantQuery & {
    invoice_id?: string | undefined;
    learner_id?: string | undefined;
    ids?: string[] | undefined;
    skip_cancelled?: boolean;
  },
) {
  const where = and(
    eq(invoices.tenantId, query.tenant_id),
    eq(invoices.institutionId, query.institution_id),
    stateCondition(query.state, query.today),
    query.skip_cancelled
      ? eq(invoices.status, "issued")
      : undefined,
    query.invoice_id
      ? eq(invoices.id, query.invoice_id)
      : undefined,
    query.ids?.length
      ? inArray(invoices.id, query.ids)
      : undefined,
    query.learner_id
      ? eq(invoices.learnerId, query.learner_id)
      : undefined,
    query.search
      ? or(learnerMatches(query.search), ilike(invoices.invoiceNumber, likePattern(query.search)))
      : undefined,
    query.class_group_id
      ? exists(
          db.select({ one: sql`1` }).from(enrolments).where(and(
            eq(enrolments.learnerId, invoices.learnerId),
            eq(enrolments.classGroupId, query.class_group_id),
            eq(enrolments.status, "active"),
          )),
        )
      : undefined,
  );
  const [total] = await db
    .select({
      count: count(),
    })
    .from(invoices)
    .innerJoin(learners, eq(learners.id, invoices.learnerId))
    .where(where);
  const ids = await db
    .select({ id: invoices.id })
    .from(invoices)
    .innerJoin(learners, eq(learners.id, invoices.learnerId))
    .where(where)
    .orderBy(sql`${invoices.id} desc`)
    .limit(query.page_size)
    .offset((query.page - 1) * query.page_size);
  const rows = ids.length === 0
    ? []
    : await db.query.invoices.findMany({
        where: {
          tenantId: query.tenant_id,
          id: {
            in: ids.map(row => row.id),
          },
        },
        with: {
          learner: learnerSummary,
          lines: {
            orderBy: { id: "asc" },
          },
        },
        orderBy: { id: "desc" },
      });
  return { rows, total: total?.count ?? 0 };
}

export async function pagePayments(db: DbClient, query: PaymentListWithTenantQuery & { skip_reversed?: boolean }) {
  const pattern = query.search
    ? likePattern(query.search)
    : null;
  const where = and(
    eq(payments.tenantId, query.tenant_id),
    eq(payments.institutionId, query.institution_id),
    query.method
      ? eq(payments.method, query.method)
      : undefined,
    query.from
      ? gte(payments.receivedOn, query.from)
      : undefined,
    query.to
      ? lte(payments.receivedOn, query.to)
      : undefined,
    query.skip_reversed
      ? eq(payments.status, "recorded")
      : undefined,
    query.ids
      ? inArray(payments.id, query.ids)
      : undefined,
    query.search && pattern
      ? or(learnerMatches(query.search), ilike(payments.receiptNumber, pattern), ilike(payments.reference, pattern))
      : undefined,
  );
  const [total] = await db
    .select({
      count: count(),
    })
    .from(payments)
    .innerJoin(learners, eq(learners.id, payments.learnerId))
    .where(where);
  const ids = await db
    .select({ id: payments.id })
    .from(payments)
    .innerJoin(learners, eq(learners.id, payments.learnerId))
    .where(where)
    .orderBy(sql`${payments.receivedOn} desc, ${payments.id} desc`)
    .limit(query.page_size)
    .offset((query.page - 1) * query.page_size);
  const rows = ids.length === 0
    ? []
    : await db.query.payments.findMany({
        where: {
          tenantId: query.tenant_id,
          id: {
            in: ids.map(row => row.id),
          },
        },
        with: paymentWith,
        orderBy: { receivedOn: "desc", id: "desc" },
      });
  return { rows, total: total?.count ?? 0 };
}

export async function summariseInvoices(db: DbClient, tenantId: string, institutionId: string, currency: string, today: string) {
  const overdue = sql`${invoices.dueOn} < ${today}`;
  const [row] = await db
    .select({
      billed: sum(invoices.totalMinor),
      owed: sum(invoices.balanceMinor),
      overdue: sql<string | null>`sum(${invoices.balanceMinor}) filter (where ${overdue})`,
      learnersOwing: countDistinct(sql`case when ${invoices.balanceMinor} > 0 then ${invoices.learnerId} end`),
    })
    .from(invoices)
    .where(and(
      eq(invoices.tenantId, tenantId),
      eq(invoices.institutionId, institutionId),
      eq(invoices.currency, currency),
      eq(invoices.status, "issued"),
    ));
  return row;
}

/** Money received per month and method. */
export async function summarisePayments(db: DbClient, tenantId: string, institutionId: string, currency: string) {
  const month = sql<string>`to_char(${payments.receivedOn}, 'YYYY-MM')`;
  return db
    .select({
      month,
      method: payments.method,
      amount: sum(payments.amountMinor),
    })
    .from(payments)
    .where(and(
      eq(payments.tenantId, tenantId),
      eq(payments.institutionId, institutionId),
      eq(payments.currency, currency),
      eq(payments.status, "recorded"),
    ))
    .groupBy(sql`1`, payments.method);
}

function issuedInvoices(tenantId: string, institutionId: string, currency: string) {
  return and(
    eq(invoices.tenantId, tenantId),
    eq(invoices.institutionId, institutionId),
    eq(invoices.currency, currency),
    eq(invoices.status, "issued"),
  );
}

/** Issued invoices per month they were issued in, from the month `since` on. */
export async function sumBilledByMonth(db: DbClient, tenantId: string, institutionId: string, currency: string, since: string) {
  const month = sql<string>`to_char(${invoices.issuedOn}, 'YYYY-MM')`;
  return db
    .select({
      month,
      amount: sum(invoices.totalMinor),
    })
    .from(invoices)
    .where(and(issuedInvoices(tenantId, institutionId, currency), gte(invoices.issuedOn, `${since}-01`)))
    .groupBy(sql`1`);
}

/** The level of the class each learner was placed in last. */
function placedLevels(db: DbClient, tenantId: string) {
  return db
    .selectDistinctOn([enrolments.learnerId], {
      learnerId: enrolments.learnerId,
      levelId: sql<string>`${educationLevels.id}`.as("placed_level_id"),
      level: sql<string>`${educationLevels.name}`.as("level_name"),
      sequence: sql<number>`${educationLevels.sequence}`.as("level_sequence"),
    })
    .from(enrolments)
    .innerJoin(classGroups, eq(classGroups.id, enrolments.classGroupId))
    .innerJoin(educationLevels, eq(educationLevels.id, classGroups.levelId))
    .where(and(eq(enrolments.tenantId, tenantId), eq(enrolments.status, "active")))
    .orderBy(enrolments.learnerId, desc(enrolments.id))
    .as("placed");
}

/** Paid and owed per level, by the class each learner was placed in last. */
export async function sumInvoicesByLevel(db: DbClient, tenantId: string, institutionId: string, currency: string) {
  const placed = placedLevels(db, tenantId);
  return db
    .select({
      levelId: sql<string | null>`${placed.levelId}`,
      level: sql<string | null>`${placed.level}`,
      paid: sum(invoices.paidMinor),
      owed: sum(invoices.balanceMinor),
    })
    .from(invoices)
    .leftJoin(placed, eq(placed.learnerId, invoices.learnerId))
    .where(issuedInvoices(tenantId, institutionId, currency))
    .groupBy(placed.levelId, placed.level, placed.sequence)
    .orderBy(sql`${placed.sequence} asc nulls last`, placed.level);
}

/** What was invoiced per kind of fee, with discounts taken off. */
export async function sumInvoicesByCategory(db: DbClient, tenantId: string, institutionId: string, currency: string) {
  return db
    .select({
      category: invoiceLines.category,
      amount: sql<string>`sum(case when ${invoiceLines.kind} = 'discount' then -${invoiceLines.amountMinor} else ${invoiceLines.amountMinor} end)`,
    })
    .from(invoiceLines)
    .innerJoin(invoices, eq(invoices.id, invoiceLines.invoiceId))
    .where(issuedInvoices(tenantId, institutionId, currency))
    .groupBy(invoiceLines.category);
}

/** How long money has been owed, and how many invoices are paid, in part or not at all. */
export async function summariseOpenInvoices(db: DbClient, tenantId: string, institutionId: string, currency: string, today: string) {
  const late = sql`(${today}::date - ${invoices.dueOn})`;
  const owed = (condition: SQL) => sql<string | null>`sum(${invoices.balanceMinor}) filter (where ${condition})`;
  const amount = (condition: SQL) => sql<number>`(count(*) filter (where ${condition}))::int`;
  const [row] = await db
    .select({
      notDue: owed(sql`${late} <= 0`),
      upTo30: owed(sql`${late} between 1 and 30`),
      upTo60: owed(sql`${late} between 31 and 60`),
      over60: owed(sql`${late} > 60`),
      unpaid: amount(sql`${invoices.balanceMinor} > 0 and ${invoices.paidMinor} = 0`),
      partPaid: amount(sql`${invoices.balanceMinor} > 0 and ${invoices.paidMinor} > 0`),
      paid: amount(sql`${invoices.balanceMinor} = 0`),
    })
    .from(invoices)
    .where(issuedInvoices(tenantId, institutionId, currency));
  return row!;
}

/** The invoices that have been overdue for the longest. */
export async function listLongestOverdue(db: DbClient, tenantId: string, institutionId: string, today: string, limit: number) {
  return db.query.invoices.findMany({
    where: {
      tenantId,
      institutionId,
      status: "issued",
      balanceMinor: { gt: 0 },
      dueOn: { lt: today },
    },
    with: { learner: learnerSummary },
    orderBy: { dueOn: "asc", id: "asc" },
    limit,
  });
}

type BreakdownRow = { id: string; amount: number };
export type BreakdownPage = { rows: BreakdownRow[]; total: number; totalMinor: number };

/** Which invoices make up a part of a chart, and what each adds to it. */
function invoicePart(db: DbClient, query: BillingBreakdownWithTenantQuery): { amount: SQL<number>; where: SQL | undefined } {
  const placed = placedLevels(db, query.tenant_id);
  const inLevel = (value: string) => {
    const learnerIds = db.select({ learnerId: placed.learnerId }).from(placed);
    return value === "none"
      ? sql`${invoices.learnerId} not in ${learnerIds}`
      : inArray(invoices.learnerId, learnerIds.where(eq(placed.levelId, value)));
  };
  const late = sql`(${query.today}::date - ${invoices.dueOn})`;
  const balance = sql<number>`${invoices.balanceMinor}`;
  const total = sql<number>`${invoices.totalMinor}`;

  switch (query.kind) {
    case "state":
      return {
        amount: total,
        where: query.value === "paid"
          ? eq(invoices.balanceMinor, 0)
          : and(gt(invoices.balanceMinor, 0), query.value === "unpaid"
              ? eq(invoices.paidMinor, 0)
              : gt(invoices.paidMinor, 0)),
      };
    case "category": {
      const charged = db
        .select({
          amount: sql<number>`coalesce(sum(case when ${invoiceLines.kind} = 'discount' then -${invoiceLines.amountMinor} else ${invoiceLines.amountMinor} end), 0)`,
        })
        .from(invoiceLines)
        .where(and(eq(invoiceLines.invoiceId, invoices.id), inArray(invoiceLines.category, query.value)));
      return {
        amount: sql<number>`(${charged})`,
        where: ne(sql`(${charged})`, 0),
      };
    }
    case "level_paid":
      return {
        amount: sql<number>`${invoices.paidMinor}`,
        where: and(gt(invoices.paidMinor, 0), inLevel(query.value)),
      };
    case "level_owed":
      return {
        amount: balance,
        where: and(gt(invoices.balanceMinor, 0), inLevel(query.value)),
      };
    case "age":
      return {
        amount: balance,
        where: and(gt(invoices.balanceMinor, 0), {
          not_due: sql`${late} <= 0`,
          up_to_30: sql`${late} between 1 and 30`,
          up_to_60: sql`${late} between 31 and 60`,
          over_60: sql`${late} > 60`,
        }[query.value]),
      };
    default:
      return {
        amount: total,
        where: eq(sql`to_char(${invoices.issuedOn}, 'YYYY-MM')`, query.value),
      };
  }
}

/** The invoices or payments behind one part of a chart, the largest first. */
export async function pageBreakdown(db: DbClient, query: BillingBreakdownWithTenantQuery): Promise<BreakdownPage> {
  const paid = query.kind === "method" || query.kind === "collected_month";
  const table = paid
    ? payments
    : invoices;
  const { amount, where } = paid
    ? {
        amount: sql<number>`${payments.amountMinor}`,
        where: and(
          eq(payments.tenantId, query.tenant_id),
          eq(payments.institutionId, query.institution_id),
          eq(payments.currency, query.currency),
          eq(payments.status, "recorded"),
          query.kind === "method"
            ? eq(payments.method, query.value)
            : eq(sql`to_char(${payments.receivedOn}, 'YYYY-MM')`, query.value),
        ),
      }
    : (() => {
        const part = invoicePart(db, query);
        return {
          amount: part.amount,
          where: and(issuedInvoices(query.tenant_id, query.institution_id, query.currency), part.where),
        };
      })();

  // The join keeps column names qualified inside the subqueries above.
  const entries = db
    .select({
      id: sql<string>`${table.id}`.as("entry_id"),
      amount: sql<number>`(${amount})::bigint`.as("entry_amount"),
    })
    .from(table)
    .innerJoin(learners, eq(learners.id, table.learnerId))
    .where(where)
    .as("entries");
  const [totals] = await db.select({
    total: count(),
    totalMinor: sum(entries.amount),
  }).from(entries);
  const rows = await db
    .select({ id: entries.id, amount: entries.amount })
    .from(entries)
    .orderBy(sql`${entries.amount} desc, ${entries.id} desc`)
    .limit(query.page_size)
    .offset((query.page - 1) * query.page_size);
  return {
    rows: rows.map(row => ({
      id: row.id,
      amount: Number(row.amount),
    })),
    total: totals?.total ?? 0,
    totalMinor: Math.max(0, Number(totals?.totalMinor ?? 0)),
  };
}

const breakdownInvoiceColumns = {
  id: true,
  invoiceNumber: true,
  title: true,
  dueOn: true,
} as const;

export async function listBreakdownInvoices(db: DbClient, tenantId: string, ids: string[]) {
  if (ids.length === 0) return [];
  return db.query.invoices.findMany({
    where: {
      tenantId,
      id: { in: ids },
    },
    columns: breakdownInvoiceColumns,
    with: { learner: learnerSummary },
  });
}

export async function listBreakdownPayments(db: DbClient, tenantId: string, ids: string[]) {
  if (ids.length === 0) return [];
  return db.query.payments.findMany({
    where: {
      tenantId,
      id: { in: ids },
    },
    columns: { id: true, receiptNumber: true, receivedOn: true },
    with: { learner: learnerSummary },
  });
}

/** What each of these learners still owes on issued invoices, per currency. */
export async function sumOwedByLearner(db: DbClient, tenantId: string, institutionId: string, learnerIds: string[]) {
  if (learnerIds.length === 0) return [];
  return db
    .select({
      learnerId: invoices.learnerId,
      currency: invoices.currency,
      owed: sum(invoices.balanceMinor),
    })
    .from(invoices)
    .where(and(
      eq(invoices.tenantId, tenantId),
      eq(invoices.institutionId, institutionId),
      eq(invoices.status, "issued"),
      inArray(invoices.learnerId, learnerIds),
    ))
    .groupBy(invoices.learnerId, invoices.currency);
}

/** What current learners owe and have left over, after `after`, for a device that receives payments. */
export async function listBalances(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  currency: string,
  { after, limit }: { after: string | undefined; limit: number },
) {
  const rows = await db.query.learners.findMany({
    where: {
      tenantId,
      institutionId,
      status: {
        in: ["active", "suspended"],
      },
      ...(after
        ? {
            id: { gt: after },
          }
        : {}),
    },
    ...learnerSummary,
    orderBy: { id: "asc" },
    limit,
  });
  if (rows.length === 0) return [];
  const ids = rows.map(row => row.id);
  const billed = await db
    .select({
      learnerId: invoices.learnerId,
      owed: sum(invoices.balanceMinor),
      paid: sum(invoices.paidMinor),
    })
    .from(invoices)
    .where(and(issuedInvoices(tenantId, institutionId, currency), inArray(invoices.learnerId, ids)))
    .groupBy(invoices.learnerId);
  const received = await db
    .select({
      learnerId: payments.learnerId,
      amount: sum(payments.amountMinor),
    })
    .from(payments)
    .where(and(
      eq(payments.tenantId, tenantId),
      eq(payments.currency, currency),
      eq(payments.status, "recorded"),
      inArray(payments.learnerId, ids),
    ))
    .groupBy(payments.learnerId);
  const billedOf = new Map(billed.map(row => [row.learnerId, row]));
  const receivedOf = new Map(received.map(row => [
    row.learnerId,
    Number(row.amount ?? 0),
  ]));
  return rows.map(learner => ({
    learner,
    owedMinor: Number(billedOf.get(learner.id)?.owed ?? 0),
    creditMinor: (receivedOf.get(learner.id) ?? 0) - Number(billedOf.get(learner.id)?.paid ?? 0),
  }));
}
