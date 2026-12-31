import { resetPasswordRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Auth"],
    summary: "Reset password with token",
  },
});

export default defineHandler(async (event) => {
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
