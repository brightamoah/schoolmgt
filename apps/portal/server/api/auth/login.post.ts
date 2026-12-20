import { identityLoginResponseSchema, loginRequestSchema } from "@athena/contracts";

export default defineEventHandler(async (event) => {
  const tenant = await resolveTenant(event);
  const input = await readValidatedBody(event, loginRequestSchema.parse);
  await enforceRateLimit(event, "login", input.email);

  const identity = await callService(
    event,
    "IDENTITY",
    "/internal/v1/auth/login",
    {
      method: "POST",
      body: { ...input, tenant_id: tenant.id },
      forwardClient: true,
    },
    payload => identityLoginResponseSchema.parse(payload),
  );

  const user = {
    id: identity.user.id,
    email: identity.user.email,
    name: identity.user.name,
    role: identity.user.role,
    tenantId: tenant.id,
    tenantSlug: tenant.slug,
  };

  // A fresh cookie on every login (no session fixation): the sealed value is fully replaced.
  await replaceUserSession(event, {
    user,
    sessionId: identity.session_id,
    loggedInAt: new Date().toISOString(),
    expiresAt: identity.expires_at,
    tenant,
  });

  return {
    user,
    tenant,
    expires_at: identity.expires_at,
  };
});
