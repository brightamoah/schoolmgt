import { savedRequestResponseSchema, sendRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Requests"],
    summary: "Send a request",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "organisation.view");
  const input = await readValidatedBody(event, sendRequestSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);
  assertOwnChange(input.change, session.user.id);

  const result = await identityRequest(
    event,
    session,
    { method: "POST", path: "requests", body: input },
    payload => savedRequestResponseSchema.parse(payload),
  );
  if (result.repeated) markRepeated(event);
  return answerRequest(event, session.tenant.id, result);
});
