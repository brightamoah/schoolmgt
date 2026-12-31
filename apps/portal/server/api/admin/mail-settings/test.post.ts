import { mailTestRequestSchema, mailTestResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Admin"],
    summary: "Send a test email",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "settings.manage");
  await requireEverySchool(event, session.tenant.id);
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
