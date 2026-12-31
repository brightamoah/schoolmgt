import { deviceStateResponseSchema, registerDeviceWithSessionRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { noteDevice, noteWiped } from "../../../../queries/identity/devices";
import { requireSessionUser } from "../../../../utils/accountSession";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["devices"],
    summary: "Say who works on a device",
    operationId: "registerDevice",
    responses: {
      200: { description: "Success" },
      401: { description: "Session is invalid" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, registerDeviceWithSessionRequestSchema.parse);
  const device = await withTenant(getDatabase(event), input.tenant_id, async (tx) => {
    const { user } = await requireSessionUser(tx, input.session_id, input.tenant_id);
    const key = { tenantId: input.tenant_id, userId: user.id, deviceId: input.device_id };
    if (input.wiped) await noteWiped(tx, key);
    return noteDevice(tx, { ...key, sessionId: input.session_id, userAgent: input.user_agent });
  });
  return deviceStateResponseSchema.parse({
    data: { cleared: device.clearedAt !== null, health_approved: device.healthApprovedAt !== null },
  });
});
