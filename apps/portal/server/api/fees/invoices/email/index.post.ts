import { documentMailResultResponseSchema, emailInvoicesRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Fees"],
    summary: "Email invoices to guardians",
  },
});

/** Emails invoices to the guardians who pay. The emails go to the queue, so nobody waits for them. */
export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, emailInvoicesRequestSchema.parse);
  const { tenantId, institution, context } = await requireBilling(event, "finance.manage", input.institution_id);
  const { items, design } = await loadInvoiceMail(event, tenantId, context.today, input);
  const appUrl = getTenantAppUrl(event, await resolveTenant(event));

  const data = await sendDocumentMail(event, items, {
    message: (item, recipient) => invoiceMessage(item, recipient, {
      institution,
      design,
      note: input.note,
      appUrl,
    }),
    number: item => item.invoice.invoice_number,
    logo: design.show_logo
      ? input.logo
      : null,
  });
  return documentMailResultResponseSchema.parse({ data });
});
