import type { AssessmentSetup } from "@athena/contracts";
import { assessmentSetupResponseSchema, assessmentSetupWithTenantQuerySchema } from "@athena/contracts";

import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { loadAssessmentSetup } from "../../../../utils/assessmentSetup";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["assessment"],
    summary: "Assessment setup",
    description: "Grading schemes with their bands, components and weights, level schemes and display settings of one institution.",
    operationId: "getAssessmentSetup",
    responses: {
      200: { description: "Assessment setup" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: AssessmentSetup }> => {
  const query = await getValidatedQuery(event, assessmentSetupWithTenantQuerySchema.parse);
  const db = getDatabase(event);
  const setup = await withTenant(db, query.tenant_id, tx => loadAssessmentSetup(tx, query.tenant_id, query.institution_id));
  return assessmentSetupResponseSchema.parse({ data: setup });
});
