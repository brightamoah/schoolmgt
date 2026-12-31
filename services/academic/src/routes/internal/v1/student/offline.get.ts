import { learnersOfflineWithTenantQuerySchema, learnersPackPageResponseSchema, learnersPackWithHealthResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { getDatabase } from "../../../../utils/db";
import { loadLearnersPage } from "../../../../utils/learnersPack";

defineRouteMeta({
  openAPI: {
    tags: ["student"],
    summary: "What a device keeps to look learners up offline",
    description: "Current learners with guardians and enrolments, with health notes only when `health` is set, a page at a time: all of a school, or those of the classes the actor teaches.",
    operationId: "getLearnersPack",
    responses: {
      200: { description: "A page of learners" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, learnersOfflineWithTenantQuerySchema.parse);
  const db = getDatabase(event);
  const data = await withTenant(db, query.tenant_id, tx => loadLearnersPage(tx, query));
  return (query.health
    ? learnersPackWithHealthResponseSchema
    : learnersPackPageResponseSchema).parse({ data });
});
