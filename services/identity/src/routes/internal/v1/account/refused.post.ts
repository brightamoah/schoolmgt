import { reportRefusedWithSessionRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { noteRefused } from "../../../../queries/identity/devices";
import { requireSessionUser } from "../../../../utils/accountSession";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["devices"],
    summary: "Report a change that was refused",
    operationId: "reportRefused",
    responses: {
      200: { description: "Success" },
      401: { description: "Session is invalid" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, reportRefusedWithSessionRequestSchema.parse);
  await withTenant(getDatabase(event), input.tenant_id, async (tx) => {
    const { user } = await requireSessionUser(tx, input.session_id, input.tenant_id);
    await noteRefused(tx, {
      tenantId: input.tenant_id,
      institutionId: input.institution_id,
      userId: user.id,
      deviceId: input.device_id,
      changeId: input.change_id,
      kind: input.kind,
      name: input.name,
      code: input.code,
      reason: input.reason,
      madeAt: new Date(input.made_at),
    });
  });
  return { ok: true as const };
});
