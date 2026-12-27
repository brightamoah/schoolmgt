import { audienceQuerySchema, idCardResponseSchema } from "@athena/contracts";
import { defineHandler, getValidatedQuery } from "nuxt/server";

/** What goes on student ID cards. Printing several at once is recorded; looking at one is not. */
export default defineHandler(async (event) => {
  const session = await requirePermission(event, "learners.view");
  const query = await getValidatedQuery(event, audienceQuerySchema.parse);
  await requireInstitution(event, session.tenant.id, query.institution_id);

  const result = await studentRequest(
    event,
    session.tenant.id,
    {
      method: "GET",
      path: "learners/cards",
      query: {
        ...query,
        ids: query.ids?.join(","),
        page: String(query.page),
      },
    },
    payload => idCardResponseSchema.parse(payload),
  );
  if (result.data.learners.length > 1) event.context.auditLabel = String(result.data.learners.length);
  else event.context.auditSkip = true;
  return result;
});
