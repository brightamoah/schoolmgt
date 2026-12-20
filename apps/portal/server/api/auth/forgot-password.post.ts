import { forgotPasswordRequestSchema } from "@athena/contracts";

export default defineEventHandler(async (event) => {
  const tenant = await resolveTenant(event);
  const input = await readValidatedBody(event, forgotPasswordRequestSchema.parse);
  await enforceRateLimit(event, "forgot-password", input.email);

  return callService(
    event,
    "IDENTITY",
    "/internal/v1/auth/forgot-password",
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
