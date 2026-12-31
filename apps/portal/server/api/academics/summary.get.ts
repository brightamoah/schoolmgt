import {
  academicSummaryResponseSchema,
  institutionIdQuerySchema,
} from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Academics"],
    summary: "Get academic structure summary",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "academics.view");
  const query = await getValidatedQuery(event, institutionIdQuerySchema.parse);
  await requireInstitution(event, session.tenant.id, query.institution_id);

  return academicRequest(
    event,
    session.tenant.id,
    {
      method: "GET",
      path: "summary",
      query: { institution_id: query.institution_id },
    },
    payload => academicSummaryResponseSchema.parse(payload),
  );
});
