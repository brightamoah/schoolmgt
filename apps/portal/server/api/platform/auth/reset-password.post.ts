import { okResponseSchema, operatorResetPasswordRequestSchema } from "@athena/contracts";
import { defineHandler, readValidatedBody } from "nuxt/server";

export default defineHandler(async (event) => {
  requireConsole(event);
  const input = await readValidatedBody(event, operatorResetPasswordRequestSchema.parse);
  await enforceRateLimit(event, "console-reset");

  return callService(
    event,
    "IDENTITY",
    "/internal/v1/platform/auth/reset-password",
    { method: "POST", body: input, forwardClient: true },
    payload => okResponseSchema.parse(payload),
  );
});
