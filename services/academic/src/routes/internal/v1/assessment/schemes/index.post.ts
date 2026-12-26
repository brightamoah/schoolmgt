import type { AssessmentSetup } from "@athena/contracts";
import { assessmentSetupResponseSchema, createGradingSchemeWithTenantRequestSchema } from "@athena/contracts";

import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { createScheme, loadAssessmentSetup } from "../../../../../utils/assessmentSetup";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["assessment"],
    summary: "Create a grading scheme",
    description: "Creates a grading scheme from a preset or custom bands. Bands must cover 0-100 without gaps or overlaps.",
    operationId: "createGradingScheme",
    responses: {
      200: { description: "Assessment setup" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: AssessmentSetup }> => {
  const input = await readValidatedBody(event, createGradingSchemeWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const setup = await withTenant(db, input.tenant_id, async (tx) => {
    await createScheme(tx, input.tenant_id, input.institution_id, input.actor_user_id, input);
    return loadAssessmentSetup(tx, input.tenant_id, input.institution_id);
  });
  return assessmentSetupResponseSchema.parse({ data: setup });
});
