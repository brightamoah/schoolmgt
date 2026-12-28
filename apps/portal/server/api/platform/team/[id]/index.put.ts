import { idParamsSchema, teamMemberChangedResponseSchema, updateTeamMemberRequestSchema } from "@athena/contracts";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

export default defineHandler(async (event) => {
  const operator = requireOperator(event, "owner");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, updateTeamMemberRequestSchema.parse);

  const { data } = await consoleRequest(
    event,
    operator.sessionId,
    { method: "PUT", path: `team/${encodeURIComponent(id)}`, body: input },
    payload => teamMemberChangedResponseSchema.parse(payload),
  );
  return { data };
});
