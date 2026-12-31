import { operatorChallengeResponseSchema, operatorLoginRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Owner Console"],
    summary: "Sign in to the owner console",
  },
});

/** First step into the owner console; the answer is always a challenge for the code. */
export default defineHandler(async (event) => {
  requireConsole(event);
  const input = await readValidatedBody(event, operatorLoginRequestSchema.parse);
  await enforceRateLimit(event, "console-login", input.email);

  return callService(
    event,
    "IDENTITY",
    "/internal/v1/platform/auth/login",
    { method: "POST", body: input, forwardClient: true },
    payload => operatorChallengeResponseSchema.parse(payload),
  );
});
