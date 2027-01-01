import { idParamsSchema, savedRequestResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Requests"],
    summary: "Take back a request",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "organisation.view");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const result = await identityRequest(
    event,
    session,
    { method: "POST", path: `requests/${encodeId(id)}/withdraw` },
    payload => savedRequestResponseSchema.parse(payload),
  );
  return answerRequest(event, session.tenant.id, result);
});
