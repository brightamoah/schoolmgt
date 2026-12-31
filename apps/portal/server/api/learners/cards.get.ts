import { idCardQuerySchema, idCardResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Learners"],
    summary: "List learner ID card records",
  },
});

/** What goes on student ID cards. Printing several at once is recorded; one card or a preview is not. */
export default defineHandler(async (event) => {
  const session = await requirePermission(event, "learners.view");
  const query = await getValidatedQuery(event, idCardQuerySchema.parse);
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
        preview: String(query.preview),
      },
    },
    payload => idCardResponseSchema.parse(payload),
  );
  if (!query.preview && result.data.learners.length > 1) event.context.auditLabel = String(result.data.learners.length);
  else event.context.auditSkip = true;
  return result;
});
