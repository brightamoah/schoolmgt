import { institutionIdQuerySchema, learnerCountsResponseSchema } from "@athena/contracts";
import { defineHandler, getValidatedQuery } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "learners.view");
  const query = await getValidatedQuery(event, institutionIdQuerySchema.parse);
  await requireInstitution(event, session.tenant.id, query.institution_id);

  return studentRequest(
    event,
    session.tenant.id,
    {
      method: "GET",
      path: "learners/counts",
      query: { institution_id: query.institution_id },
    },
    payload => learnerCountsResponseSchema.parse(payload),
  );
});
