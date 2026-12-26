import { mailTestRequestSchema, mailTestResponseSchema } from "@athena/contracts";
import { defineHandler, readValidatedBody } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "settings.manage");
  const input = await readValidatedBody(event, mailTestRequestSchema.parse);
  // Test sends reach arbitrary addresses through the tenant SMTP server: throttle them.
  await enforceRateLimit(event, "mail-test", session.user.id);

  return callService(
    event,
    "NOTIFICATION",
    "/internal/v1/mail/settings/test",
    {
      method: "POST",
      body: { tenant_id: session.tenant.id, to: input.to, purpose: input.purpose },
    },
    payload => mailTestResponseSchema.parse(payload),
  );
});
