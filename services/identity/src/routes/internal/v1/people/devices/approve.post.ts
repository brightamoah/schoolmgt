import { approveDeviceWithSessionRequestSchema, memberDeviceResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { approveHealth, findDevice } from "../../../../../queries/identity/devices";
import { requirePermission, requireSessionUser } from "../../../../../utils/accountSession";
import { getDatabase } from "../../../../../utils/db";
import { deviceNotFound, requireAboveDevice, toMemberDevice } from "../../../../../utils/devices";

defineRouteMeta({
  openAPI: {
    tags: ["devices"],
    summary: "Allow or stop health notes on a device",
    operationId: "approveDevice",
    responses: {
      200: { description: "Success" },
      401: { description: "Session is invalid" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, approveDeviceWithSessionRequestSchema.parse);
  const device = await withTenant(getDatabase(event), input.tenant_id, async (tx) => {
    const { user, permissions } = await requireSessionUser(tx, input.session_id, input.tenant_id);
    requirePermission(permissions, "people.manage");
    const found = await findDevice(tx, input.tenant_id, input.id);
    if (!found) throw deviceNotFound();
    requireAboveDevice(permissions, found);
    await approveHealth(tx, input.tenant_id, found.id, input.health
      ? user.id
      : null);
    return (await findDevice(tx, input.tenant_id, found.id))!;
  });
  return memberDeviceResponseSchema.parse({
    data: toMemberDevice(device),
  });
});
