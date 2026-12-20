import { verifyEmailRequestSchema } from "@athena/contracts";

export default defineEventHandler(async (event) => {
  const tenant = await resolveTenant(event);
  const input = await readValidatedBody(event, verifyEmailRequestSchema.parse);
  await enforceRateLimit(event, "verify-email");

  return callService(
    event,
    "IDENTITY",
    "/internal/v1/auth/verify-email",
    {
      method: "POST",
      body: { ...input, tenant_id: tenant.id },
    },
    () => ({ ok: true }),
  );
});
