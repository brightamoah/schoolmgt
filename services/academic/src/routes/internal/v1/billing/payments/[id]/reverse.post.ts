import { idParamsSchema, paymentResponseSchema, reversePaymentWithContextRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { reversePayment } from "../../../../../../utils/billing";
import { getDatabase } from "../../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["billing"],
    summary: "Reverse a payment recorded by mistake",
    operationId: "reversePayment",
    responses: {
      200: { description: "Success" },
      404: { description: "PAYMENT_NOT_FOUND" },
      409: { description: "PAYMENT_REVERSED" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, reversePaymentWithContextRequestSchema.parse);
  const db = getDatabase(event);
  const data = await withTenant(db, input.tenant_id, tx => reversePayment(tx, id, input));
  return paymentResponseSchema.parse({ data });
});
