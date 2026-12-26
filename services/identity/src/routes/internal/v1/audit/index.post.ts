import { okResponseSchema, recordAuditEventRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { recordAudit } from "../../../../utils/audit";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["audit"],
    summary: "Record a change the portal made",
    operationId: "recordAuditEvent",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, recordAuditEventRequestSchema.parse);
  await withTenant(getDatabase(event), input.tenant_id, tx => recordAudit(event, tx, {
    tenantId: input.tenant_id,
    action: input.action,
    actor: input.actor_user_id
      ? { id: input.actor_user_id, name: input.actor_name ?? "" }
      : null,
    subjectId: input.subject_id,
    subjectLabel: input.subject_label,
  }));
  return okResponseSchema.parse({ ok: true });
});
