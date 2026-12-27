import { prepareRemindersRequestSchema, prepareRemindersResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { getDatabase } from "../../../../../utils/db";
import { prepareReminders } from "../../../../../utils/reminders";

defineRouteMeta({
  openAPI: {
    tags: ["billing"],
    summary: "Who to remind about unpaid invoices",
    operationId: "prepareFeeReminders",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, prepareRemindersRequestSchema.parse);
  const data = await withTenant(getDatabase(event), input.tenant_id, tx => prepareReminders(
    tx,
    { tenantId: input.tenant_id, institutionId: input.institution_id, currency: input.currency },
    input.invoice_ids,
  ));
  return prepareRemindersResponseSchema.parse({ data });
});
