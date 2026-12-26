import type { ReportCard } from "@athena/contracts";
import { idParamsSchema, reportCardResponseSchema, reportCardWithTenantQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { assessmentActorFrom } from "../../../../../utils/assessment";
import { loadReportCard } from "../../../../../utils/assessmentResults";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["assessment"],
    summary: "Report card",
    description: "A learner's report card for one term: subject results, overall average, attendance, remarks and next term's start. Only people who manage assessment see unpublished results.",
    operationId: "getReportCard",
    responses: {
      200: { description: "Report card" },
      403: { description: "NOT_CLASS_TEACHER" },
      404: { description: "LEARNER_NOT_FOUND or PERIOD_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: ReportCard }> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const query = await getValidatedQuery(event, reportCardWithTenantQuerySchema.parse);
  const db = getDatabase(event);
  const card = await withTenant(db, query.tenant_id, tx =>
    loadReportCard(tx, query.tenant_id, id, query, assessmentActorFrom(query)));
  return reportCardResponseSchema.parse({ data: card });
});
