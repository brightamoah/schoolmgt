import { signupRequestSchema, signupResponseSchema } from "@athena/contracts";

export default defineEventHandler(async (event) => {
  const tenant = await resolveTenant(event);
  const input = await readValidatedBody(event, signupRequestSchema.parse);
  await enforceRateLimit(event, "signup", input.email);

  return callService(
    event,
    "IDENTITY",
    "/internal/v1/auth/signup",
    {
      method: "POST",
      body: {
        ...input,
        tenant_id: tenant.id,
        app_url: getTenantAppUrl(event, tenant),
      },
    },
    payload => signupResponseSchema.parse(payload),
  );
});
