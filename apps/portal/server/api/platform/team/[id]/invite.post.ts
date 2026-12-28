import { idParamsSchema, teamMemberChangedResponseSchema } from "@athena/contracts";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler } from "nuxt/server";

export default defineHandler(async (event) => {
  const operator = requireOperator(event, "owner");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  await enforceRateLimit(event, "console-team", operator.id);

  return answerTeamInvitation(event, await consoleRequest(
    event,
    operator.sessionId,
    {
      method: "POST",
      path: `team/${encodeURIComponent(id)}/invite`,
      body: {
        app_url: requireConsoleUrl(event),
      },
    },
    payload => teamMemberChangedResponseSchema.parse(payload),
  ));
});
