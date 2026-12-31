import { signupRequestSchema, signupResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Auth"],
    summary: "Create an account",
  },
});

export default defineHandler(async (event) => {
  const tenant = await resolveTenant(event);
  const input = await readValidatedBody(event, signupRequestSchema.parse);
  await enforceRateLimit(event, "signup", input.email);
  await requireHumanCheck(event, "signup");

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
