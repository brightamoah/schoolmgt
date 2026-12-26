import { mailSettingsResponseSchema } from "@athena/contracts";
import { defineHandler } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "settings.manage");

  return callService(
    event,
    "NOTIFICATION",
    `/internal/v1/mail/settings?tenant_id=${encodeURIComponent(session.tenant.id)}`,
    { method: "GET" },
    payload => mailSettingsResponseSchema.parse(payload),
  );
});
