import { idParamsSchema, movePositionWithSessionRequestSchema, positionResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { requirePermission, requireSessionUser } from "../../../../../../utils/accountSession";
import { getDatabase } from "../../../../../../utils/db";
import { movePosition } from "../../../../../../utils/positions";

defineRouteMeta({
  openAPI: {
    tags: ["organisation"],
    summary: "Put a position under another one",
    operationId: "movePosition",
    responses: {
      200: { description: "Success" },
      403: { description: "FORBIDDEN" },
      404: { description: "POSITION_NOT_FOUND" },
      409: { description: "POSITION_CYCLE" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, movePositionWithSessionRequestSchema.parse);
  const data = await withTenant(getDatabase(event), input.tenant_id, async (tx) => {
    const { permissions, schools } = await requireSessionUser(tx, input.session_id, input.tenant_id);
    requirePermission(permissions, "organisation.manage");
    return movePosition(tx, input.tenant_id, schools, id, input.parent_id);
  });
  return positionResponseSchema.parse({ data });
});
