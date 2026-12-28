import { okResponseSchema, operatorForgotPasswordRequestSchema } from "@athena/contracts";
import { defineHandler, readValidatedBody } from "nuxt/server";

export default defineHandler(async (event) => {
  requireConsole(event);
  const input = await readValidatedBody(event, operatorForgotPasswordRequestSchema.parse);
  await enforceRateLimit(event, "console-forgot", input.email);

  return callService(
    event,
    "IDENTITY",
    "/internal/v1/platform/auth/forgot-password",
    {
      method: "POST",
      body: {
        ...input,
        app_url: requireConsoleUrl(event),
      },
    },
    payload => okResponseSchema.parse(payload),
  );
});
