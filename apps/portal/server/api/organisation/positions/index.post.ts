import { positionInputSchema, positionResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Organisation"],
    summary: "Create a staff position",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "organisation.manage");
  const input = await readValidatedBody(event, positionInputSchema.parse);
  if (input.institution_id) await requireInstitution(event, session.tenant.id, input.institution_id);

  return identityRequest(
    event,
    session,
    { method: "POST", path: "organisation/positions", body: input },
    payload => positionResponseSchema.parse(payload),
  );
});
