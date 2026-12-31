import { addTeamMemberRequestSchema, teamMemberChangedResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Owner Console"],
    summary: "Add a platform operator",
  },
});

export default defineHandler(async (event) => {
  const operator = requireOperator(event, "owner");
  const input = await readValidatedBody(event, addTeamMemberRequestSchema.parse);
  await enforceRateLimit(event, "console-team", operator.id);

  return answerTeamInvitation(event, await consoleRequest(
    event,
    operator.sessionId,
    {
      method: "POST",
      path: "team",
      body: {
        ...input,
        app_url: requireConsoleUrl(event),
      },
    },
    payload => teamMemberChangedResponseSchema.parse(payload),
  ));
});
