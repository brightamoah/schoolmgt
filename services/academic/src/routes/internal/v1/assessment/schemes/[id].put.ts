import type { AssessmentSetup } from "@athena/contracts";
import { assessmentSetupResponseSchema, idParamsSchema, updateGradingSchemeWithTenantRequestSchema } from "@athena/contracts";

import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { loadAssessmentSetup, updateScheme } from "../../../../../utils/assessmentSetup";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["assessment"],
    summary: "Edit a grading scheme",
    description: "Renames a scheme and replaces its bands. A scheme results were published with becomes a new version instead.",
    operationId: "updateGradingScheme",
    responses: {
      200: { description: "Assessment setup" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: AssessmentSetup }> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, updateGradingSchemeWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const setup = await withTenant(db, input.tenant_id, async (tx) => {
    await updateScheme(tx, input.tenant_id, input.institution_id, id, input.actor_user_id, input);
    return loadAssessmentSetup(tx, input.tenant_id, input.institution_id);
  });
  return assessmentSetupResponseSchema.parse({ data: setup });
});
