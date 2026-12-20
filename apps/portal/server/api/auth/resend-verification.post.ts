import { resendVerificationRequestSchema } from "@athena/contracts";

export default defineEventHandler(async (event) => {
  const tenant = await resolveTenant(event);
  const input = await readValidatedBody(event, resendVerificationRequestSchema.parse);
  await enforceRateLimit(event, "resend-verification", input.email);

  return callService(
    event,
    "IDENTITY",
    "/internal/v1/auth/resend-verification",
    {
      method: "POST",
      body: {
        ...input,
        tenant_id: tenant.id,
        app_url: getTenantAppUrl(event, tenant),
      },
    },
    () => ({ ok: true }),
  );
});
