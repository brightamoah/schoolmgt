import { idParamsSchema, staffRequestResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Requests"],
    summary: "Get a request",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "organisation.view");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  return identityRequest(event, session, { method: "GET", path: `requests/${encodeId(id)}` }, payload => staffRequestResponseSchema.parse(payload));
});
