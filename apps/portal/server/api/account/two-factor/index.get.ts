import { twoFactorStatusResponseSchema } from "@athena/contracts";
import { defineHandler } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requireAuthenticatedSession(event);

  return identityRequest(
    event,
    session,
    { method: "GET", path: "account/two-factor" },
    payload => twoFactorStatusResponseSchema.parse(payload),
  );
});
