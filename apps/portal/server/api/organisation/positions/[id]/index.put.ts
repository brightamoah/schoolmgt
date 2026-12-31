import { idParamsSchema, positionInputSchema, positionResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Organisation"],
    summary: "Update a staff position",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "organisation.manage");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, positionInputSchema.parse);
  if (input.institution_id) await requireInstitution(event, session.tenant.id, input.institution_id);

  return identityRequest(
    event,
    session,
    { method: "PUT", path: `organisation/positions/${encodeId(id)}`, body: input },
    payload => positionResponseSchema.parse(payload),
  );
});
