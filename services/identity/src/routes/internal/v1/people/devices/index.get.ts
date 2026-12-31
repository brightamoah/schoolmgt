import { accountSessionQuerySchema, memberDeviceListResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { listDevices } from "../../../../../queries/identity/devices";
import { requirePermission, requireSessionUser } from "../../../../../utils/accountSession";
import { getDatabase } from "../../../../../utils/db";
import { toMemberDevice } from "../../../../../utils/devices";

const MOST_DEVICES = 500;

defineRouteMeta({
  openAPI: {
    tags: ["devices"],
    summary: "Devices that keep work for offline use",
    operationId: "listDevices",
    responses: {
      200: { description: "Success" },
      401: { description: "Session is invalid" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, accountSessionQuerySchema.parse);
  const rows = await withTenant(getDatabase(event), query.tenant_id, async (tx) => {
    const { permissions } = await requireSessionUser(tx, query.session_id, query.tenant_id);
    requirePermission(permissions, "people.manage");
    return listDevices(tx, query.tenant_id, MOST_DEVICES);
  });
  return memberDeviceListResponseSchema.parse({
    data: rows.map(toMemberDevice),
  });
});
