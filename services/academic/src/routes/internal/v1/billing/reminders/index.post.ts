import { okResponseSchema, recordRemindersRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { insertReminders } from "../../../../../queries/billing/reminders";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["billing"],
    summary: "Remember which reminders were sent",
    operationId: "recordFeeReminders",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, recordRemindersRequestSchema.parse);
  await withTenant(getDatabase(event), input.tenant_id, tx => insertReminders(tx, input.sent.map(item => ({
    tenantId: input.tenant_id,
    institutionId: input.institution_id,
    learnerId: item.learner_id,
    balanceMinor: item.balance_minor,
    sentByUserId: input.actor_user_id,
  }))));
  return okResponseSchema.parse({ ok: true });
});
