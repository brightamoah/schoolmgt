import type { invoiceMailWithTenantRequestSchema } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import type { z } from "zod";
import { MAX_EMAIL_DOCUMENTS } from "@athena/contracts";
import { pageInvoices } from "../queries/billing/accounts";
import { toInvoiceDetail } from "./billing";
import { loadInvoiceDesign } from "./invoiceDocuments";
import { loadFeeRecipients } from "./reminders";

/** The chosen invoices with everyone who should get them. */
export async function prepareInvoiceMail(db: DbClient, input: z.infer<typeof invoiceMailWithTenantRequestSchema>) {
  const { selection } = input;
  const { rows, total } = await pageInvoices(db, {
    tenant_id: input.tenant_id,
    institution_id: input.institution_id,
    today: input.today,
    page: 1,
    page_size: MAX_EMAIL_DOCUMENTS,
    skip_cancelled: true,
    ...(selection.kind === "chosen"
      ? { state: "all" as const, ids: selection.invoice_ids }
      : { state: selection.state, search: selection.search, class_group_id: selection.class_group_id }),
  });
  const recipients = await loadFeeRecipients(db, input.tenant_id, [
    ...new Set(rows.map(row => row.learnerId)),
  ]);
  return {
    items: rows.map(row => ({
      invoice: toInvoiceDetail(row, input.today),
      recipients: recipients.get(row.learnerId) ?? [],
    })),
    design: await loadInvoiceDesign(db, input.tenant_id, input.institution_id),
    total,
  };
}
