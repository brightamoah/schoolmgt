import { emailInvoicesRequestSchema, emailInvoicesResponseSchema } from "@athena/contracts";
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

  const notices = items.flatMap(item => item.recipients.map(recipient => ({
    invoiceId: item.invoice.id,
    message: invoiceMessage(item, recipient, {
      institution,
      design,
      note: input.note,
      appUrl,
    }),
  })));
  const accepted = await sendInvoiceMail(event, notices.map(({ message }) => message), design.show_logo
    ? input.logo
    : null);
  const reached = new Set(notices.filter((_, index) => accepted[index]).map(notice => notice.invoiceId));
  const wanted = new Set(notices.map(notice => notice.invoiceId));

  const data = {
    sent: reached.size,
    emails: accepted.filter(Boolean).length,
    skipped: items.length - wanted.size,
    failed: wanted.size - reached.size,
  };
  event.context.auditLabel = items.filter(item => reached.has(item.invoice.id)).map(item => item.invoice.invoice_number).join(", ").slice(0, 200);
  if (data.sent === 0) event.context.auditSkip = true;
  setToast(event, data.failed > 0
    ? "failed"
    : data.sent === 0
      ? "nobody"
      : "sent", {
    params: data,
    kind: data.failed > 0 || data.sent === 0
      ? "warning"
      : "success",
  });
  return emailInvoicesResponseSchema.parse({ data });
});
