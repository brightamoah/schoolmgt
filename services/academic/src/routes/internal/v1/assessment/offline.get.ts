import type { AssessmentPack } from "@athena/contracts";
import { assessmentOfflineWithTenantQuerySchema, assessmentPackResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { assessmentActorFrom } from "../../../../utils/assessment";
import { loadAssessmentPack } from "../../../../utils/assessmentPack";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["assessment"],
    summary: "What a device keeps to enter marks offline",
    description: "This term's assessments of the subjects the actor teaches, with their learners and marks.",
    operationId: "getAssessmentPack",
    responses: {
      200: { description: "Assessment pack" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: AssessmentPack }> => {
  const query = await getValidatedQuery(event, assessmentOfflineWithTenantQuerySchema.parse);
  const db = getDatabase(event);
  const pack = await withTenant(db, query.tenant_id, tx =>
    loadAssessmentPack(tx, query.tenant_id, query.institution_id, assessmentActorFrom(query), query.today));
  return assessmentPackResponseSchema.parse({ data: pack });
});
