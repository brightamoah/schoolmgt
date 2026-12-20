import { resetPasswordRequestSchema } from "@athena/contracts";

export default defineEventHandler(async (event) => {
  const tenant = await resolveTenant(event);
  const input = await readValidatedBody(event, resetPasswordRequestSchema.parse);
  await enforceRateLimit(event, "reset-password");

  return callService(
    event,
    "IDENTITY",
    "/internal/v1/auth/reset-password",
    {
      method: "POST",
      body: { ...input, tenant_id: tenant.id },
    },
    () => ({ ok: true }),
  );
});
