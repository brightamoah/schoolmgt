import { requestTypeInputSchema, requestTypeResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Requests"],
    summary: "Add a kind of request",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "requests.manage");
  const input = await readValidatedBody(event, requestTypeInputSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);
  return identityRequest(
    event,
    session,
    { method: "POST", path: "requests/types", body: input },
    payload => requestTypeResponseSchema.parse(payload),
  );
});
