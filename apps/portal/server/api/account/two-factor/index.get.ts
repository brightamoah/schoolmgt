import { twoFactorStatusResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Account"],
    summary: "Get two-factor authentication status",
  },
});

export default defineHandler(async (event) => {
  const session = await requireAuthenticatedSession(event);

  return identityRequest(
    event,
    session,
    { method: "GET", path: "account/two-factor" },
    payload => twoFactorStatusResponseSchema.parse(payload),
  );
});
