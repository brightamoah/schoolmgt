import { invoiceMailPreviewResponseSchema, previewInvoiceMailRequestSchema, UNREACHABLE_SHOWN } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Fees"],
    summary: "Preview invoice email recipients",
  },
});

/** Who would get these invoices by email. Sends nothing. */
export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, previewInvoiceMailRequestSchema.parse);
  const { tenantId, context } = await requireBilling(event, "finance.manage", input.institution_id);
  const { items, total } = await loadInvoiceMail(event, tenantId, context.today, input);

  const unreachable = items.filter(item => item.recipients.length === 0);
  return invoiceMailPreviewResponseSchema.parse({
    data: {
      invoices: items.length - unreachable.length,
      emails: items.reduce((sum, item) => sum + item.recipients.length, 0),
      beyond_limit: Math.max(0, total - items.length),
      unreachable: unreachable.length,
      unreachable_learners: [
        ...new Set(unreachable.map(item => item.invoice.learner.name)),
      ].slice(0, UNREACHABLE_SHOWN),
    },
  });
});
