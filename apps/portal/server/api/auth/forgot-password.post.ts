import { forgotPasswordRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Auth"],
    summary: "Request a password reset email",
  },
});

export default defineHandler(async (event) => {
  const tenant = await resolveTenant(event);
  const input = await readValidatedBody(event, forgotPasswordRequestSchema.parse);
  await enforceRateLimit(event, "forgot-password", input.email);
  await requireHumanCheck(event, "forgot-password");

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
