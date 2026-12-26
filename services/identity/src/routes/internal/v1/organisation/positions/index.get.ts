import { accountSessionQuerySchema, positionListResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { requirePermission, requireSessionUser } from "../../../../../utils/accountSession";
import { getDatabase } from "../../../../../utils/db";
import { loadPositions } from "../../../../../utils/positions";

defineRouteMeta({
  openAPI: {
    tags: ["organisation"],
    summary: "The organogram",
    operationId: "listPositions",
    responses: {
      200: { description: "Success" },
      403: { description: "FORBIDDEN" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, accountSessionQuerySchema.parse);
  const data = await withTenant(getDatabase(event), query.tenant_id, async (tx) => {
    const { permissions } = await requireSessionUser(tx, query.session_id, query.tenant_id);
    requirePermission(permissions, "organisation.view");
    return loadPositions(tx, query.tenant_id);
  });
  return positionListResponseSchema.parse({ data });
});
