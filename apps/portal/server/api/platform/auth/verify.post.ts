import type { OperatorSignedInResponse } from "@athena/contracts";
import { operatorSessionStartedResponseSchema, operatorVerifyRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Owner Console"],
    summary: "Verify an operator sign-in code",
  },
});

export default defineHandler(async (event): Promise<OperatorSignedInResponse> => {
  requireConsole(event);
  const input = await readValidatedBody(event, operatorVerifyRequestSchema.parse);
  await enforceRateLimit(event, "console-code", input.challenge);

  const { data } = await callService(
    event,
    "IDENTITY",
    "/internal/v1/platform/auth/verify",
    { method: "POST", body: input, forwardClient: true },
    payload => operatorSessionStartedResponseSchema.parse(payload),
  );
  await startConsoleSession(event, data.operator, data.session_id);
  return {
    data: { operator: data.operator, recovery_codes: data.recovery_codes },
  };
});
