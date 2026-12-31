import { bulkInvoiceRequestSchema, issueFeesResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Fees"],
    summary: "Issue invoices in bulk",
  },
});

/** The same invoice for a class, some levels, the whole school or chosen learners. */
export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, bulkInvoiceRequestSchema.parse);
  const { tenantId, context } = await requireBilling(event, "finance.manage", input.institution_id);

  const result = await billingRequest(
    event,
    tenantId,
    {
      method: "POST",
      path: "invoices/bulk",
      body: {
        ...input,
        ...context,
      },
    },
    payload => issueFeesResponseSchema.parse(payload),
  );
  if (input.dry_run) {
    event.context.auditSkip = true;
    setToast(event, null);
  }
  else {
    setToast(event, "", {
      params: { count: result.data.issued },
    });
  }
  return result;
});
