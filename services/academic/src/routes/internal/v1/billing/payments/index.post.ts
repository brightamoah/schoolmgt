import { recordPaymentWithContextRequestSchema, savedPaymentResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { recordPayment } from "../../../../../utils/billing";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["billing"],
    summary: "Record a payment and settle the oldest invoices",
    description: "A device sends its own `change` and, on a receipt it already gave out, a number set aside for it. The same `request_id` is recorded once.",
    operationId: "recordPayment",
    responses: {
      200: { description: "Success" },
      404: { description: "LEARNER_NOT_FOUND" },
      409: { description: "PAYMENT_REPEATED or CHANGE_ID_USED" },
      422: { description: "PAYMENT_IN_FUTURE" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, recordPaymentWithContextRequestSchema.parse);
  const db = getDatabase(event);
  const result = await withTenant(db, input.tenant_id, tx => recordPayment(tx, input));
  return savedPaymentResponseSchema.parse(result);
});
