import {
  academicYearListResponseSchema,
  institutionIdQuerySchema,
} from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Academics"],
    summary: "List academic years",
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
      path: "years",
      query: { institution_id: query.institution_id },
    },
    payload => academicYearListResponseSchema.parse(payload),
  );
});
