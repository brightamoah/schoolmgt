import type { AssessmentSetup } from "@athena/contracts";
import { assessmentSetupResponseSchema, saveComponentsWithTenantRequestSchema } from "@athena/contracts";

import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { loadAssessmentSetup, saveComponents } from "../../../../utils/assessmentSetup";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["assessment"],
    summary: "Save assessment components",
    description: "Replaces the components and weights of the school or of one level (weights add up to 100; an empty list removes a level override).",
    operationId: "saveAssessmentComponents",
    responses: {
      200: { description: "Assessment setup" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: AssessmentSetup }> => {
  const input = await readValidatedBody(event, saveComponentsWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const setup = await withTenant(db, input.tenant_id, async (tx) => {
    await saveComponents(tx, input.tenant_id, input.institution_id, input);
    return loadAssessmentSetup(tx, input.tenant_id, input.institution_id);
  });
  return assessmentSetupResponseSchema.parse({ data: setup });
});
