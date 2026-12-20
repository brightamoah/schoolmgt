import { mailSettingsResponseSchema } from "@athena/contracts";

export default defineEventHandler(async (event) => {
  const session = await requireTenantAdmin(event);

  return callService(
    event,
    "NOTIFICATION",
    `/internal/v1/mail/settings?tenant_id=${encodeURIComponent(session.tenant.id)}`,
    { method: "GET" },
    payload => mailSettingsResponseSchema.parse(payload),
  );
});
