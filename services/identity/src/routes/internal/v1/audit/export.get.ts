import { AUDIT_EXPORT_LIMIT, auditExportResponseSchema, auditExportWithSessionQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { listAuditEvents } from "../../../../queries/audit/events";
import { requirePermission, requireSessionUser } from "../../../../utils/accountSession";
import { auditRange, toAuditEvents } from "../../../../utils/audit";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["audit"],
    summary: "Audit events for a file",
    operationId: "exportAuditEvents",
    responses: {
      200: { description: "Success" },
      403: { description: "FORBIDDEN" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, auditExportWithSessionQuerySchema.parse);
  const rows = await withTenant(getDatabase(event), query.tenant_id, async (tx) => {
    const { permissions } = await requireSessionUser(tx, query.session_id, query.tenant_id);
    requirePermission(permissions, "audit.view");
    return toAuditEvents(tx, query.tenant_id, await listAuditEvents(tx, {
      tenantId: query.tenant_id,
      area: query.area,
      actorUserId: query.actor_user_id,
      ...auditRange(query),
    }, { limit: AUDIT_EXPORT_LIMIT, offset: 0 }));
  });
  return auditExportResponseSchema.parse({
    data: rows,
  });
});
