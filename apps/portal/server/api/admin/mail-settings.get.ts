import { mailSettingsResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Admin"],
    summary: "Get email server settings",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "settings.manage");
  await requireEverySchool(event, session.tenant.id);

  return callService(
    event,
    "NOTIFICATION",
    `/internal/v1/mail/settings?tenant_id=${encodeURIComponent(session.tenant.id)}`,
    { method: "GET" },
    payload => mailSettingsResponseSchema.parse(payload),
  );
});
