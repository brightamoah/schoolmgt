import { createSchoolRequestSchema, platformSchoolChangedResponseSchema } from "@athena/contracts";
import { defineHandler, readValidatedBody } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requirePlatformAdmin(event);
  const input = await readValidatedBody(event, createSchoolRequestSchema.parse);
  // Every school sends an email.
  await enforceRateLimit(event, "platform-school", session.user.id);

  return answerSchoolChange(event, await identityRequest(
    event,
    session,
    {
      method: "POST",
      path: "platform/schools",
      body: {
        ...input,
        app_url: getTenantAppUrl(event, await resolveTenant(event)),
      },
    },
    payload => platformSchoolChangedResponseSchema.parse(payload),
  ));
});
