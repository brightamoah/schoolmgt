import { paymentResponseSchema, recordPaymentWithContextRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { recordPayment } from "../../../../../utils/billing";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["billing"],
    summary: "Record a payment and settle the oldest invoices",
    operationId: "recordPayment",
    responses: {
      200: { description: "Success" },
      404: { description: "LEARNER_NOT_FOUND" },
      409: { description: "PAYMENT_REPEATED" },
      422: { description: "PAYMENT_IN_FUTURE" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, recordPaymentWithContextRequestSchema.parse);
  const db = getDatabase(event);
  const data = await withTenant(db, input.tenant_id, tx => recordPayment(tx, input));
  return paymentResponseSchema.parse({ data });
});
