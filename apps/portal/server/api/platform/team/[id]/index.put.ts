import { idParamsSchema, teamMemberChangedResponseSchema, updateTeamMemberRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Owner Console"],
    summary: "Update an operator",
  },
});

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
