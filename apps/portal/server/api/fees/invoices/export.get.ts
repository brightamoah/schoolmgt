import type { InvoiceExportPage } from "@athena/contracts";
import { invoiceExportQuerySchema, invoiceExportResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Fees"],
    summary: "Export invoices as CSV",
  },
});

/** Full invoices, the school and its invoice design: everything the export page prints. */
export default defineHandler(async (event): Promise<{ data: InvoiceExportPage }> => {
  const query = await getValidatedQuery(event, invoiceExportQuerySchema.parse);
  const { tenantId, institution, context } = await requireBilling(event, "finance.view", query.institution_id);

  const { data } = await billingRequest(
    event,
    tenantId,
    {
      method: "GET",
      path: "invoices/export",
      query: {
        ...query,
        ids: query.ids?.join(","),
        today: context.today,
      },
    },
    payload => invoiceExportResponseSchema.parse(payload),
  );
  return {
    data: { ...data, institution },
  };
});
