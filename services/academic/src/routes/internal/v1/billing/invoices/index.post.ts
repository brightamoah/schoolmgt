import { createInvoiceWithContextRequestSchema, invoiceDetailResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { createInvoice, loadInvoice } from "../../../../../utils/billing";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["billing"],
    summary: "Invoice one learner",
    operationId: "createInvoice",
    responses: {
      200: { description: "Success" },
      404: { description: "LEARNER_NOT_FOUND" },
      422: { description: "DUE_DATE_PAST" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, createInvoiceWithContextRequestSchema.parse);
  const db = getDatabase(event);
  const data = await withTenant(db, input.tenant_id, async (tx) => {
    const id = await createInvoice(tx, input);
    return loadInvoice(tx, input.tenant_id, id, input.today);
  });
  return invoiceDetailResponseSchema.parse({ data });
});
