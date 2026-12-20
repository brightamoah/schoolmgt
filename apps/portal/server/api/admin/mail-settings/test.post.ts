import { mailTestRequestSchema, mailTestResponseSchema } from "@athena/contracts";

export default defineEventHandler(async (event) => {
  const session = await requireTenantAdmin(event);
  const input = await readValidatedBody(event, mailTestRequestSchema.parse);
  // Test sends reach arbitrary addresses through the tenant SMTP server: throttle them.
  await enforceRateLimit(event, "mail-test", session.user.id);

  return callService(
    event,
    "NOTIFICATION",
    "/internal/v1/mail/settings/test",
    {
      method: "POST",
      body: { tenant_id: session.tenant.id, to: input.to },
    },
    payload => mailTestResponseSchema.parse(payload),
  );
});
