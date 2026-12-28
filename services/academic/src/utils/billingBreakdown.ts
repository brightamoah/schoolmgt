import type { BillingBreakdownItem, BillingBreakdownResponse, BillingBreakdownWithTenantQuery } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { listBreakdownInvoices, listBreakdownPayments, pageBreakdown } from "../queries/billing/accounts";
import { toBilledLearner } from "./billing";

/** The entries behind one part of a chart, and what they add up to. */
export async function loadBillingBreakdown(db: DbClient, query: BillingBreakdownWithTenantQuery): Promise<BillingBreakdownResponse> {
  const { rows, total, totalMinor } = await pageBreakdown(db, query);
  const ids = rows.map(row => row.id);
  const details = new Map<string, Omit<BillingBreakdownItem, "amount_minor">>(
    query.kind === "method" || query.kind === "collected_month"
      ? (await listBreakdownPayments(db, query.tenant_id, ids)).map(row => [
          row.id,
          {
            id: row.id,
            source: "payment",
            number: row.receiptNumber,
            title: null,
            date: row.receivedOn,
            learner: toBilledLearner(row.learner),
          },
        ])
      : (await listBreakdownInvoices(db, query.tenant_id, ids)).map(row => [
          row.id,
          {
            id: row.id,
            source: "invoice",
            number: row.invoiceNumber,
            title: row.title,
            date: row.dueOn,
            learner: toBilledLearner(row.learner),
          },
        ]),
  );
  return {
    data: rows.flatMap((row) => {
      const detail = details.get(row.id);
      return detail
        ? [
            { ...detail, amount_minor: row.amount },
          ]
        : [];
    }),
    meta: {
      total,
      total_minor: totalMinor,
      page: query.page,
      page_size: query.page_size,
    },
  };
}
