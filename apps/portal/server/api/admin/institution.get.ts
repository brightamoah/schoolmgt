import { tenantSettingsResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Admin"],
    summary: "Get tenant and institution settings",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "settings.manage");
  await requireEverySchool(event, session.tenant.id);

  return callService(
    event,
    "TENANT",
    `/internal/v1/tenants/${encodeURIComponent(session.tenant.id)}/settings`,
    { method: "GET" },
    payload => tenantSettingsResponseSchema.parse(payload),
  );
});
