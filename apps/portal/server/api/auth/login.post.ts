import { identityLoginResultSchema, loginRequestSchema } from "@athena/contracts";
import { defineHandler, readValidatedBody } from "nuxt/server";

/** Signs in, or answers with a challenge when the account also needs a code. */
export default defineHandler(async (event) => {
  const tenant = await resolveTenant(event);
  const input = await readValidatedBody(event, loginRequestSchema.parse);
  await enforceRateLimit(event, "login", input.email);

  const result = await callService(
    event,
    "IDENTITY",
    "/internal/v1/auth/login",
    {
      method: "POST",
      body: { ...input, tenant_id: tenant.id },
      forwardClient: true,
    },
    payload => identityLoginResultSchema.parse(payload),
  );

  return "challenge" in result
    ? { challenge: result.challenge }
    : startPortalSession(event, tenant, result);
});
