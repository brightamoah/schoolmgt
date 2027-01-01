import { requestSetupQuerySchema, requestSetupResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Requests"],
    summary: "Kinds of requests, and who can decide them",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "organisation.view");
  const query = await getValidatedQuery(event, requestSetupQuerySchema.parse);
  await requireInstitution(event, session.tenant.id, query.institution_id);
  return identityRequest(
    event,
    session,
    {
      method: "GET",
      path: "requests/setup",
      query: {
        ...query,
        choices: String(query.choices),
      },
    },
    payload => requestSetupResponseSchema.parse(payload),
  );
});
