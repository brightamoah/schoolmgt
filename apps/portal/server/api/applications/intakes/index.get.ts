import { intakeListQuerySchema, intakeListResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Admissions"],
    summary: "List admission intakes",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "admissions.view");
  const query = await getValidatedQuery(event, intakeListQuerySchema.parse);
  await requireInstitution(event, session.tenant.id, query.institution_id);

  return admissionsRequest(
    event,
    session.tenant.id,
    {
      method: "GET",
      path: "intakes",
      query,
    },
    payload => intakeListResponseSchema.parse(payload),
  );
});
