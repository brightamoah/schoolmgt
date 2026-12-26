import type { AssessmentSetup } from "@athena/contracts";
import { assessmentSetupResponseSchema, updateAssessmentSettingsWithTenantRequestSchema } from "@athena/contracts";

import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { loadAssessmentSetup, saveSettings } from "../../../../utils/assessmentSetup";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["assessment"],
    summary: "Save assessment settings",
    description: "The school-wide grading scheme and whether positions are shown.",
    operationId: "updateAssessmentSettings",
    responses: {
      200: { description: "Assessment setup" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: AssessmentSetup }> => {
  const input = await readValidatedBody(event, updateAssessmentSettingsWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const setup = await withTenant(db, input.tenant_id, async (tx) => {
    await saveSettings(tx, input.tenant_id, input.institution_id, input);
    return loadAssessmentSetup(tx, input.tenant_id, input.institution_id);
  });
  return assessmentSetupResponseSchema.parse({ data: setup });
});
