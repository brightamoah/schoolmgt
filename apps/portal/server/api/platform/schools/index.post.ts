import { createSchoolRequestSchema, platformSchoolChangedResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Owner Console"],
    summary: "Provision a new school tenant",
  },
});

export default defineHandler(async (event) => {
  const operator = requireOperator(event);
  const input = await readValidatedBody(event, createSchoolRequestSchema.parse);
  // Every school sends an email.
  await enforceRateLimit(event, "platform-school", operator.id);

  return answerSchoolChange(event, await consoleRequest(
    event,
    operator.sessionId,
    {
      method: "POST",
      path: "schools",
      body: {
        ...input,
        app_url: getSystemUrl(event),
      },
    },
    payload => platformSchoolChangedResponseSchema.parse(payload),
  ));
});
