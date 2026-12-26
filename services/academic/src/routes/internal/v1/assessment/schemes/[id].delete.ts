import type { AssessmentSetup } from "@athena/contracts";
import { assessmentSetupResponseSchema, idParamsSchema, institutionScopeSchema } from "@athena/contracts";

import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { loadAssessmentSetup, removeScheme } from "../../../../../utils/assessmentSetup";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["assessment"],
    summary: "Delete a grading scheme",
    description: "Deletes a scheme no results were graded with.",
    operationId: "deleteGradingScheme",
    responses: {
      200: { description: "Assessment setup" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: AssessmentSetup }> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const query = await getValidatedQuery(event, institutionScopeSchema.parse);
  const db = getDatabase(event);
  const setup = await withTenant(db, query.tenant_id, async (tx) => {
    await removeScheme(tx, query.tenant_id, query.institution_id, id);
    return loadAssessmentSetup(tx, query.tenant_id, query.institution_id);
  });
  return assessmentSetupResponseSchema.parse({ data: setup });
});
