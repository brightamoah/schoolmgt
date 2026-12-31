import { settleRefusedWithSessionRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { settleRefused } from "../../../../queries/identity/devices";
import { requireSessionUser } from "../../../../utils/accountSession";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["devices"],
    summary: "Say that a refused change was sent or discarded",
    operationId: "settleRefused",
    responses: {
      200: { description: "Success" },
      401: { description: "Session is invalid" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, settleRefusedWithSessionRequestSchema.parse);
  await withTenant(getDatabase(event), input.tenant_id, async (tx) => {
    const { user } = await requireSessionUser(tx, input.session_id, input.tenant_id);
    await settleRefused(tx, {
      tenantId: input.tenant_id,
      userId: user.id,
      changeId: input.change_id,
      outcome: input.outcome,
    });
  });
  return { ok: true as const };
});
