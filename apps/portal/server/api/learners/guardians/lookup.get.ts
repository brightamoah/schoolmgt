import { guardianLookupRequestQuerySchema, guardianMatchListResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Learners"],
    summary: "Look up an existing guardian",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "learners.manage");
  const query = await getValidatedQuery(event, guardianLookupRequestQuerySchema.parse);

  return studentRequest(
    event,
    session.tenant.id,
    {
      method: "GET",
      path: "guardians/lookup",
      query: { phone: query.phone },
    },
    payload => guardianMatchListResponseSchema.parse(payload),
  );
});
