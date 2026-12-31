import { learnerExportQuerySchema, learnerExportResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Learners"],
    summary: "Export learners as CSV",
  },
});

/** Takes personal details of many families out at once, so it needs more than seeing the list. */
export default defineHandler(async (event) => {
  const session = await requirePermission(event, "learners.manage");
  const query = await getValidatedQuery(event, learnerExportQuerySchema.parse);
  await requireInstitution(event, session.tenant.id, query.institution_id);

  const result = await studentRequest(
    event,
    session.tenant.id,
    { method: "GET", path: "learners/export", query },
    payload => learnerExportResponseSchema.parse(payload),
  );
  event.context.auditLabel = String(result.data.length);
  return result;
});
