import type { LearnerImportCompareResponse } from "@athena/contracts";
import { compareLearnerImportWithTenantRequestSchema, learnerImportCompareResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { getDatabase } from "../../../../../../utils/db";
import { compareLearners } from "../../../../../../utils/learnerImport";

defineRouteMeta({
  openAPI: {
    tags: ["student"],
    summary: "Compare an import with known learners",
    description:
      "Says which details up to 50 rows of a spreadsheet would change about learners who are already here. Changes nothing.",
    operationId: "compareLearnerImport",
    responses: {
      200: { description: "Changes by row" },
    },
  },
});

export default defineHandler(async (event): Promise<LearnerImportCompareResponse> => {
  const input = await readValidatedBody(event, compareLearnerImportWithTenantRequestSchema.parse);
  const data = await withTenant(getDatabase(event), input.tenant_id, tx =>
    compareLearners(tx, input.tenant_id, input.institution_id, input.rows));
  return learnerImportCompareResponseSchema.parse({ data });
});
