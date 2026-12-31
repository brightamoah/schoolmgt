import { idParamsSchema, removeTeamMemberRequestSchema, teamMemberChangedResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Owner Console"],
    summary: "Remove an operator",
  },
});

export default defineHandler(async (event) => {
  const operator = requireOperator(event, "owner");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, removeTeamMemberRequestSchema.parse);

  const { data } = await consoleRequest(
    event,
    operator.sessionId,
    { method: "DELETE", path: `team/${encodeURIComponent(id)}`, body: input },
    payload => teamMemberChangedResponseSchema.parse(payload),
  );
  return { data };
});
