import { documentMailPreviewResponseSchema, previewInvoiceMailRequestSchema } from "@athena/contracts";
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
  return documentMailPreviewResponseSchema.parse({
    data: previewDocumentMail(items, total, item => item.invoice.learner.name),
  });
});
