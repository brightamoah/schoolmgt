import { accountSessionQuerySchema, idParamsSchema, okResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { requirePermission, requireSessionUser } from "../../../../../../utils/accountSession";
import { getDatabase } from "../../../../../../utils/db";
import { removePosition } from "../../../../../../utils/positions";

defineRouteMeta({
  openAPI: {
    tags: ["organisation"],
    summary: "Delete a position; its children move up",
    operationId: "deletePosition",
    responses: {
      200: { description: "Success" },
      403: { description: "FORBIDDEN" },
      404: { description: "POSITION_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const query = await getValidatedQuery(event, accountSessionQuerySchema.parse);
  await withTenant(getDatabase(event), query.tenant_id, async (tx) => {
    const { permissions, schools } = await requireSessionUser(tx, query.session_id, query.tenant_id);
    requirePermission(permissions, "organisation.manage");
    await removePosition(tx, query.tenant_id, schools, id);
  });
  return okResponseSchema.parse({ ok: true });
});
