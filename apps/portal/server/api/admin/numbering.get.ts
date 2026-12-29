import { numberingQuerySchema, numberingResponseSchema } from "@athena/contracts";
import { defineHandler, getValidatedQuery } from "nuxt/server";

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, numberingQuerySchema.parse);
  const session = await requirePermission(event, "settings.manage", "finance.manage");
  const institution = await requireInstitution(event, session.tenant.id, query.institution_id);

  return billingRequest(
    event,
    session.tenant.id,
    {
      method: "GET",
      path: "numbering",
      query: {
        ...query,
        today: schoolToday(institution),
      },
    },
    payload => numberingResponseSchema.parse(payload),
  );
});
