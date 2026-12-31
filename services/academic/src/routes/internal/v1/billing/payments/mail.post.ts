import { receiptMailResponseSchema, receiptMailWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { getDatabase } from "../../../../../utils/db";
import { prepareReceiptMail } from "../../../../../utils/receiptMail";

defineRouteMeta({
  openAPI: {
    tags: ["billing"],
    summary: "Payments to email a receipt for, with the guardians who should get it",
    description: "Only reads: the portal hands the emails to the queue.",
    operationId: "prepareReceiptMail",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, receiptMailWithTenantRequestSchema.parse);
  const data = await withTenant(getDatabase(event), input.tenant_id, tx => prepareReceiptMail(tx, input));
  return receiptMailResponseSchema.parse({ data });
});
