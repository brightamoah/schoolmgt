import type { FamilyPage } from "@athena/contracts";
import {
  familyOverviewQuerySchema,
  familyOverviewResponseSchema,
  hasModule,
  idParamsSchema,
} from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Family"],
    summary: "Get family learner details",
  },
});

/** One linked learner: published results, attendance and fees in one response. */
export default defineHandler(async (event): Promise<{ data: FamilyPage }> => {
  const session = await requireAuthenticatedSession(event);
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const query = await getValidatedQuery(event, familyOverviewQuerySchema.parse);
  const tenantId = session.tenant.id;

  // The learner's school decides "today" and the currency; academic-service checks the link again.
  const institution = await requireFamilyInstitution(event, tenantId, session.user.id, id);

  const { data } = await studentRequest(
    event,
    tenantId,
    {
      method: "GET",
      path: `family/learners/${encodeId(id)}`,
      query: {
        ...query,
        user_id: session.user.id,
        institution_id: institution.id,
        today: schoolToday(institution),
        currency: institution.currency,
      },
    },
    payload => familyOverviewResponseSchema.parse(payload),
  );
  return {
    data: {
      ...data,
      account: hasModule(institution, "fees")
        ? data.account
        : null,
      institution,
    },
  };
});
