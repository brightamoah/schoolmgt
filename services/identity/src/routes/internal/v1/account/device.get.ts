import { deviceStateResponseSchema, deviceWithSessionQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { findOwnDevice } from "../../../../queries/identity/devices";
import { requireSessionUser } from "../../../../utils/accountSession";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["devices"],
    summary: "What the signed-in person may keep on a device",
    operationId: "getDevice",
    responses: {
      200: { description: "Success" },
      401: { description: "Session is invalid" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, deviceWithSessionQuerySchema.parse);
  const device = await withTenant(getDatabase(event), query.tenant_id, async (tx) => {
    const { user } = await requireSessionUser(tx, query.session_id, query.tenant_id);
    return findOwnDevice(tx, { tenantId: query.tenant_id, userId: user.id, deviceId: query.device_id });
  });
  return deviceStateResponseSchema.parse({
    data: {
      cleared: Boolean(device?.clearedAt),
      health_approved: Boolean(device?.healthApprovedAt),
    },
  });
});
