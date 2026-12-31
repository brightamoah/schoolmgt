import { positionResponseSchema, positionWithSessionInputSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { requirePermission, requireSessionUser } from "../../../../../utils/accountSession";
import { getDatabase } from "../../../../../utils/db";
import { savePosition } from "../../../../../utils/positions";

defineRouteMeta({
  openAPI: {
    tags: ["organisation"],
    summary: "Add a position",
    operationId: "createPosition",
    responses: {
      200: { description: "Success" },
      403: { description: "FORBIDDEN" },
      422: { description: "HOLDER_NOT_STAFF" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, positionWithSessionInputSchema.parse);
  const data = await withTenant(getDatabase(event), input.tenant_id, async (tx) => {
    const { permissions, schools } = await requireSessionUser(tx, input.session_id, input.tenant_id);
    requirePermission(permissions, "organisation.manage");
    return savePosition(tx, input.tenant_id, schools, input);
  });
  return positionResponseSchema.parse({ data });
});
