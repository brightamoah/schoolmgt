import { idParamsSchema, movePositionRequestSchema, positionResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Organisation"],
    summary: "Move a staff position in the hierarchy",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "organisation.manage");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, movePositionRequestSchema.parse);

  return identityRequest(
    event,
    session,
    { method: "POST", path: `organisation/positions/${encodeId(id)}/move`, body: input },
    payload => positionResponseSchema.parse(payload),
  );
});
