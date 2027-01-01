import { idParamsSchema, requestTypeInputSchema, requestTypeResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Requests"],
    summary: "Change a kind of request",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "requests.manage");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, requestTypeInputSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);
  return identityRequest(
    event,
    session,
    { method: "PUT", path: `requests/types/${encodeId(id)}`, body: input },
    payload => requestTypeResponseSchema.parse(payload),
  );
});
