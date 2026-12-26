import { auditListResponseSchema, auditListWithSessionQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { countAuditEvents, listAuditEvents } from "../../../../queries/audit/events";
import { requirePermission, requireSessionUser } from "../../../../utils/accountSession";
import { auditRange, toAuditEvents } from "../../../../utils/audit";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["audit"],
    summary: "Audit events, newest first",
    operationId: "listAuditEvents",
    responses: {
      200: { description: "Success" },
      403: { description: "FORBIDDEN" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, auditListWithSessionQuerySchema.parse);
  const filter = {
    tenantId: query.tenant_id,
    area: query.area,
    actorUserId: query.actor_user_id,
    ...auditRange(query),
  };

  const { rows, total } = await withTenant(getDatabase(event), query.tenant_id, async (tx) => {
    const { permissions } = await requireSessionUser(tx, query.session_id, query.tenant_id);
    requirePermission(permissions, "audit.view");
    return {
      rows: await toAuditEvents(tx, query.tenant_id, await listAuditEvents(tx, filter, {
        limit: query.page_size,
        offset: (query.page - 1) * query.page_size,
      })),
      total: await countAuditEvents(tx, filter),
    };
  });
  return auditListResponseSchema.parse({
    data: rows,
    meta: { total, page: query.page, page_size: query.page_size },
  });
});
