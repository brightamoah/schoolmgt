import { confirmTwoFactorRequestSchema, recoveryCodesResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Account"],
    summary: "Confirm two-factor setup",
  },
});

export default defineHandler(async (event) => {
  const session = await requireAuthenticatedSession(event);

  const input = await readValidatedBody(event, confirmTwoFactorRequestSchema.parse);

  await enforceRateLimit(event, "two-factor-settings", session.user.id);

  const result = await identityRequest(
    event,
    session,
    {
      method: "POST",
      path: "account/two-factor/confirm",
      body: input,
    },
    payload => recoveryCodesResponseSchema.parse(payload),
  );

  forgetUserSessionChecks(session.user.id);

  return result;
});
