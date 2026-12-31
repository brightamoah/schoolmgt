import type { receiptMailWithTenantRequestSchema } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import type { z } from "zod";
import { MAX_EMAIL_DOCUMENTS } from "@athena/contracts";
import { pagePayments, sumOwedByLearner } from "../queries/billing/accounts";
import { toPayment } from "./billing";
import { loadInvoiceDesign } from "./invoiceDocuments";
import { loadFeeRecipients } from "./reminders";

/** The chosen payments with everyone who should get the receipt. */
export async function prepareReceiptMail(db: DbClient, input: z.infer<typeof receiptMailWithTenantRequestSchema>) {
  const { selection, tenant_id: tenantId, institution_id: institutionId } = input;
  const { rows, total } = await pagePayments(db, {
    tenant_id: tenantId,
    institution_id: institutionId,
    page: 1,
    page_size: MAX_EMAIL_DOCUMENTS,
    skip_reversed: true,
    ...(selection.kind === "chosen"
      ? { ids: selection.payment_ids }
      : {
          method: selection.method,
          from: selection.from,
          to: selection.to,
          search: selection.search,
        }),
  });
  const learnerIds = [
    ...new Set(rows.map(row => row.learnerId)),
  ];
  const recipients = await loadFeeRecipients(db, tenantId, learnerIds);
  const owed = new Map((await sumOwedByLearner(db, tenantId, institutionId, learnerIds))
    .map(row => [
      `${row.learnerId} ${row.currency}`,
      Number(row.owed ?? 0),
    ]));
  return {
    items: rows.map(row => ({
      payment: toPayment(row),
      owed_minor: owed.get(`${row.learnerId} ${row.currency}`) ?? 0,
      recipients: recipients.get(row.learnerId) ?? [],
    })),
    design: await loadInvoiceDesign(db, tenantId, institutionId),
    total,
  };
}
