import { recoveryCodesResponseSchema, secureTwoFactorRequestSchema } from "@athena/contracts";
import { defineHandler, readValidatedBody } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requireAuthenticatedSession(event);
  const input = await readValidatedBody(event, secureTwoFactorRequestSchema.parse);
  await enforceRateLimit(event, "two-factor-settings", session.user.id);

  return identityRequest(
    event,
    session,
    { method: "POST", path: "account/two-factor/recovery-codes", body: input },
    payload => recoveryCodesResponseSchema.parse(payload),
  );
});
