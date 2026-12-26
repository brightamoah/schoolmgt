import type { AssessmentSetup } from "@athena/contracts";
import { assessmentSetupResponseSchema, setLevelSchemeWithTenantRequestSchema } from "@athena/contracts";

import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { loadAssessmentSetup, saveLevelScheme } from "../../../../utils/assessmentSetup";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["assessment"],
    summary: "Set a level's grading scheme",
    description: "Links a level to its own grading scheme, or back to the school default with scheme_id null.",
    operationId: "setLevelGradingScheme",
    responses: {
      200: { description: "Assessment setup" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: AssessmentSetup }> => {
  const input = await readValidatedBody(event, setLevelSchemeWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const setup = await withTenant(db, input.tenant_id, async (tx) => {
    await saveLevelScheme(tx, input.tenant_id, input.institution_id, input);
    return loadAssessmentSetup(tx, input.tenant_id, input.institution_id);
  });
  return assessmentSetupResponseSchema.parse({ data: setup });
});
