import { accountSessionQuerySchema, refusedChangeListResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { listRefused } from "../../../../../queries/identity/devices";
import { requirePermission, requireSessionUser } from "../../../../../utils/accountSession";
import { getDatabase } from "../../../../../utils/db";

const MOST_CHANGES = 200;

defineRouteMeta({
  openAPI: {
    tags: ["devices"],
    summary: "Changes from devices that were refused",
    operationId: "listRefusedChanges",
    responses: {
      200: { description: "Success" },
      401: { description: "Session is invalid" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, accountSessionQuerySchema.parse);
  const rows = await withTenant(getDatabase(event), query.tenant_id, async (tx) => {
    const { permissions } = await requireSessionUser(tx, query.session_id, query.tenant_id);
    requirePermission(permissions, "people.manage");
    return listRefused(tx, query.tenant_id, MOST_CHANGES);
  });
  return refusedChangeListResponseSchema.parse({
    data: rows.map(row => ({
      id: row.id,
      user_id: row.userId,
      user_name: row.user.name,
      kind: row.kind,
      name: row.name,
      reason: row.reason,
      made_at: row.madeAt.toISOString(),
      settled_at: row.settledAt?.toISOString() ?? null,
      outcome: row.outcome,
    })),
  });
});
