import { positionListResponseSchema, starterPositionsWithSessionRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { requirePermission, requireSessionUser } from "../../../../../utils/accountSession";
import { getDatabase } from "../../../../../utils/db";
import { createStarterPositions } from "../../../../../utils/positions";

defineRouteMeta({
  openAPI: {
    tags: ["organisation"],
    summary: "Fill an empty organogram",
    operationId: "createStarterPositions",
    responses: {
      200: { description: "Success" },
      403: { description: "FORBIDDEN" },
      409: { description: "ORGANOGRAM_NOT_EMPTY" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, starterPositionsWithSessionRequestSchema.parse);
  const data = await withTenant(getDatabase(event), input.tenant_id, async (tx) => {
    const { permissions, schools } = await requireSessionUser(tx, input.session_id, input.tenant_id);
    requirePermission(permissions, "organisation.manage");
    return createStarterPositions(tx, input.tenant_id, schools, input.positions);
  });
  return positionListResponseSchema.parse({ data });
});
