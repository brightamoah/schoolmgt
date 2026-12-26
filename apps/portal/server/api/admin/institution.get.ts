import { tenantSettingsResponseSchema } from "@athena/contracts";
import { defineHandler } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "settings.manage");

  return callService(
    event,
    "TENANT",
    `/internal/v1/tenants/${encodeURIComponent(session.tenant.id)}/settings`,
    { method: "GET" },
    payload => tenantSettingsResponseSchema.parse(payload),
  );
});
