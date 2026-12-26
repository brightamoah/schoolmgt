import type { LearnerImportCheckResponse } from "@athena/contracts";
import { checkLearnerImportWithTenantRequestSchema, learnerImportCheckResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { getDatabase } from "../../../../../../utils/db";
import { findImportIssues } from "../../../../../../utils/learnerImport";

defineRouteMeta({
  openAPI: {
    tags: ["student"],
    summary: "Check a learner import",
    description:
      "Says which rows of a spreadsheet cannot be added as they are: admission numbers of someone else, closed or full classes, houses of another school and learners who seem to exist already. Learners who are already here are marked too. Changes nothing.",
    operationId: "checkLearnerImport",
    responses: {
      200: { description: "Problems by row" },
    },
  },
});

export default defineHandler(async (event): Promise<LearnerImportCheckResponse> => {
  const input = await readValidatedBody(event, checkLearnerImportWithTenantRequestSchema.parse);
  const { issues } = await withTenant(getDatabase(event), input.tenant_id, tx =>
    findImportIssues(tx, input.tenant_id, input.institution_id, input.rows));
  return learnerImportCheckResponseSchema.parse({
    data: { issues },
  });
});
