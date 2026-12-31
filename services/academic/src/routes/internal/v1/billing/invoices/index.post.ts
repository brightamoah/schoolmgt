import { createInvoiceWithContextRequestSchema, savedInvoiceResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { createInvoice, loadInvoice } from "../../../../../utils/billing";
import { isRepeated } from "../../../../../utils/changes";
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
  const result = await withTenant(db, input.tenant_id, async (tx) => {
    if (input.id && await isRepeated(tx, input.tenant_id, "invoice", input, input.id)) {
      return { data: await loadInvoice(tx, input.tenant_id, input.id, input.today), repeated: true };
    }
    const id = await createInvoice(tx, input);
    return { data: await loadInvoice(tx, input.tenant_id, id, input.today), repeated: false };
  });
  return savedInvoiceResponseSchema.parse(result);
});
