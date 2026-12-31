import { deviceWithSessionRequestSchema, memberDeviceResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { clearDevice, findDevice } from "../../../../../queries/identity/devices";
import { revokeSession } from "../../../../../queries/identity/sessions";
import { requirePermission, requireSessionUser } from "../../../../../utils/accountSession";
import { getDatabase } from "../../../../../utils/db";
import { deviceNotFound, requireAboveDevice, toMemberDevice } from "../../../../../utils/devices";

defineRouteMeta({
  openAPI: {
    tags: ["devices"],
    summary: "Sign a device out and have it remove everything",
    operationId: "clearDevice",
    responses: {
      200: { description: "Success" },
      401: { description: "Session is invalid" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, deviceWithSessionRequestSchema.parse);
  const device = await withTenant(getDatabase(event), input.tenant_id, async (tx) => {
    const { user, permissions } = await requireSessionUser(tx, input.session_id, input.tenant_id);
    requirePermission(permissions, "people.manage");
    const found = await findDevice(tx, input.tenant_id, input.id);
    if (!found) throw deviceNotFound();
    requireAboveDevice(permissions, found);
    await clearDevice(tx, input.tenant_id, found.id, user.id);
    if (found.sessionId) await revokeSession(tx, found.sessionId, input.tenant_id);
    return (await findDevice(tx, input.tenant_id, found.id))!;
  });
  return memberDeviceResponseSchema.parse({
    data: toMemberDevice(device),
  });
});
