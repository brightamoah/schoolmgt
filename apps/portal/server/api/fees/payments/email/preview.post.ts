import { documentMailPreviewResponseSchema, previewReceiptMailRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Fees"],
    summary: "Preview receipt email recipients",
  },
});

/** Who would get these receipts by email. Sends nothing. */
export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, previewReceiptMailRequestSchema.parse);
  const { tenantId } = await requireBilling(event, "finance.collect", input.institution_id);
  const { items, total } = await loadReceiptMail(event, tenantId, input);
  return documentMailPreviewResponseSchema.parse({
    data: previewDocumentMail(items, total, item => item.payment.learner.name),
  });
});
