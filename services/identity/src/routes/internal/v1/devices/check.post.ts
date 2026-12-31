import { checkDeviceResponseSchema, checkDeviceWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { listClearedUsers, noteTold } from "../../../../queries/identity/devices";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["devices"],
    summary: "Which people a device has to forget",
    operationId: "checkDevice",
    responses: {
      200: { description: "Success" },
      401: { description: "Session is invalid" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, checkDeviceWithTenantRequestSchema.parse);
  const cleared = await withTenant(getDatabase(event), input.tenant_id, async (tx) => {
    const rows = await listClearedUsers(tx, input.tenant_id, input.device_id, input.user_ids);
    for (const { userId } of rows) {
      await noteTold(tx, { tenantId: input.tenant_id, userId, deviceId: input.device_id });
    }
    return rows.map(row => row.userId);
  });
  return checkDeviceResponseSchema.parse({
    data: { cleared },
  });
});
