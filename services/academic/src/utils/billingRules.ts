import type { BulkDiscount, FeeAudience, Residency } from "@athena/contracts";

export type OpenInvoice = { id: string; totalMinor: number; dueOn: string };
export type OpenPayment = { id: string; amountMinor: number; receivedOn: string };
export type Allocation = { paymentId: string; invoiceId: string; amountMinor: number };

/**
 * Decides which payments settle which invoices of one learner. Existing allocations stay where
 * they are as long as both sides still exist and the invoice still needs them; whatever is free
 * then goes to the invoice due first, oldest payment first. The rest remains credit. Ids are UUIDv7,
 * so they break ties in creation order.
 */
export function planAllocations(
  invoices: readonly OpenInvoice[],
  payments: readonly OpenPayment[],
  existing: readonly Allocation[],
): Allocation[] {
  const byDue = [...invoices].sort((a, b) => a.dueOn.localeCompare(b.dueOn) || a.id.localeCompare(b.id));
  const byDate = [...payments].sort((a, b) => a.receivedOn.localeCompare(b.receivedOn) || a.id.localeCompare(b.id));
  const needed = new Map(byDue.map(invoice => [invoice.id, invoice.totalMinor]));
  const free = new Map(byDate.map(payment => [payment.id, payment.amountMinor]));
  const plan = new Map<string, Allocation>();

  function allocate(paymentId: string, invoiceId: string, wanted: number) {
    const amount = Math.min(wanted, free.get(paymentId) ?? 0, needed.get(invoiceId) ?? 0);
    if (amount <= 0) return;
    free.set(paymentId, free.get(paymentId)! - amount);
    needed.set(invoiceId, needed.get(invoiceId)! - amount);
    const key = `${paymentId}:${invoiceId}`;
    plan.set(key, { paymentId, invoiceId, amountMinor: (plan.get(key)?.amountMinor ?? 0) + amount });
  }

  const paymentOrder = new Map(byDate.map((payment, index) => [payment.id, index]));
  const kept = existing
    .filter(item => paymentOrder.has(item.paymentId) && needed.has(item.invoiceId))
    .sort((a, b) => paymentOrder.get(a.paymentId)! - paymentOrder.get(b.paymentId)!);
  for (const item of kept) allocate(item.paymentId, item.invoiceId, item.amountMinor);
  for (const invoice of byDue) {
    for (const payment of byDate) allocate(payment.id, invoice.id, Number.POSITIVE_INFINITY);
  }
  return [
    ...plan.values(),
  ];
}

/** The lines of a fee structure that a day or boarding learner pays. */
export function linesFor<T extends { audience: FeeAudience }>(lines: readonly T[], residency: Residency): T[] {
  return lines.filter(line => line.audience === "all" || line.audience === residency);
}

/** What a discount takes off one invoice, in whole minor units. */
export function discountAmount(discount: BulkDiscount, totalMinor: number): number {
  return discount.kind === "amount"
    ? discount.amount_minor
    : Math.round(totalMinor * discount.percent / 100);
}

export function formatBillingNumber(kind: "invoice" | "receipt", institutionCode: string, year: number, sequence: number) {
  const prefix = kind === "invoice"
    ? "INV"
    : "RCT";
  return `${prefix}/${institutionCode.trim().toUpperCase()}/${year}/${String(sequence).padStart(5, "0")}`;
}

/** The six months up to and including the month of `today`, oldest first. */
export function lastMonths(today: string, count = 6): string[] {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7)) - 1;
  return Array.from({ length: count }, (_, index) =>
    new Date(Date.UTC(year, month - (count - 1 - index), 1)).toISOString().slice(0, 7));
}
