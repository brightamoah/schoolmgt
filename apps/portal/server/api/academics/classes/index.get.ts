import {
  classGroupListRequestQuerySchema,
  classGroupListResponseSchema,
} from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Academics"],
    summary: "List classes",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "academics.view");
  const query = await getValidatedQuery(event, classGroupListRequestQuerySchema.parse);
  await requireInstitution(event, session.tenant.id, query.institution_id);

  return academicRequest(
    event,
    session.tenant.id,
    {
      method: "GET",
      path: "classes",
      query: { institution_id: query.institution_id, academic_year_id: query.academic_year_id },
    },
    payload => classGroupListResponseSchema.parse(payload),
  );
});
