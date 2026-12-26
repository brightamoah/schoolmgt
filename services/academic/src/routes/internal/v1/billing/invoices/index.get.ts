import { invoiceListResponseSchema, invoiceListWithTenantQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { pageInvoices } from "../../../../../queries/billing/accounts";
import { toInvoice } from "../../../../../utils/billing";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["billing"],
    summary: "Invoices, filtered and paginated",
    operationId: "listInvoices",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, invoiceListWithTenantQuerySchema.parse);
  const db = getDatabase(event);
  const { rows, total } = await withTenant(db, query.tenant_id, tx => pageInvoices(tx, query));
  return invoiceListResponseSchema.parse({
    data: rows.map(row => toInvoice(row, query.today)),
    meta: { total, page: query.page, page_size: query.page_size },
  });
});
