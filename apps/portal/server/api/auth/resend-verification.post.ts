import { resendVerificationRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Auth"],
    summary: "Resend email verification link",
  },
});

export default defineHandler(async (event) => {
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
