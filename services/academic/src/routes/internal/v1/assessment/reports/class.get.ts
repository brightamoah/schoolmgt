import type { ClassReportCards } from "@athena/contracts";
import { classReportCardsResponseSchema, classReportCardsWithTenantQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { assessmentActorFrom } from "../../../../../utils/assessment";
import { loadClassReportCards } from "../../../../../utils/assessmentResults";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["assessment"],
    summary: "Report cards of a class",
    description:
      "Every report card of one class and term, by surname. Learners without marks are left out. Only people who manage assessment get unpublished results.",
    operationId: "getClassReportCards",
    responses: {
      200: { description: "Report cards" },
      403: { description: "NOT_CLASS_TEACHER" },
      404: { description: "CLASS_NOT_FOUND or PERIOD_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: ClassReportCards }> => {
  const query = await getValidatedQuery(event, classReportCardsWithTenantQuerySchema.parse);
  const result = await withTenant(getDatabase(event), query.tenant_id, tx =>
    loadClassReportCards(tx, query.tenant_id, {
      institutionId: query.institution_id,
      classGroupId: query.class_group_id,
      academicPeriodId: query.academic_period_id,
      today: query.today,
    }, assessmentActorFrom(query)));
  return classReportCardsResponseSchema.parse({ data: result });
});
