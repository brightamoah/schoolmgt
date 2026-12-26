import { identityLoginResponseSchema, verifySignInRequestSchema } from "@athena/contracts";
import { defineHandler, readValidatedBody } from "nuxt/server";

/** The second step of signing in: a code from the authenticator app, or a recovery code. */
export default defineHandler(async (event) => {
  const tenant = await resolveTenant(event);
  const input = await readValidatedBody(event, verifySignInRequestSchema.parse);
  await enforceRateLimit(event, "two-factor", input.challenge);

  const identity = await callService(
    event,
    "IDENTITY",
    "/internal/v1/auth/two-factor",
    {
      method: "POST",
      body: { ...input, tenant_id: tenant.id },
      forwardClient: true,
    },
    payload => identityLoginResponseSchema.parse(payload),
  );
  return startPortalSession(event, tenant, identity);
});
