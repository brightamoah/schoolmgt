import type { Learner } from "@athena/contracts";
import { idParamsSchema, learnerDetailQuerySchema, learnerResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { getDatabase } from "../../../../../../utils/db";
import { loadLearner } from "../../../../../../utils/learners";

defineRouteMeta({
  openAPI: {
    tags: ["student"],
    summary: "Get a learner",
    description:
      "A learner with guardians and enrolment history. Health notes are included only with include_health=true, which the portal sets for people who manage learners.",
    operationId: "getLearner",
    responses: {
      200: { description: "Learner" },
      404: { description: "LEARNER_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: Learner }> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const query = await getValidatedQuery(event, learnerDetailQuerySchema.parse);
  const db = getDatabase(event);

  const learner = await withTenant(db, query.tenant_id, tx =>
    loadLearner(tx, query.tenant_id, id, query.include_health));
  return learnerResponseSchema.parse({ data: learner });
});
