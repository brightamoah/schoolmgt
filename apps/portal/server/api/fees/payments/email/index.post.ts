import { documentMailResultResponseSchema, emailReceiptsRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Fees"],
    summary: "Email receipts to guardians",
  },
});

/** Emails receipts to the guardians who pay. The emails go to the queue, so nobody waits for them. */
export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, emailReceiptsRequestSchema.parse);
  const { tenantId, institution } = await requireBilling(event, "finance.collect", input.institution_id);
  const { items, design } = await loadReceiptMail(event, tenantId, input);

  const data = await sendDocumentMail(event, items, {
    message: (item, recipient) => receiptMessage(item, recipient, { institution, design, note: input.note }),
    number: item => item.payment.receipt_number,
    logo: design.show_logo
      ? input.logo
      : null,
  });
  return documentMailResultResponseSchema.parse({ data });
});
