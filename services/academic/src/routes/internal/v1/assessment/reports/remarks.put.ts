import type { ReportRemarks } from "@athena/contracts";
import { reportRemarksResponseSchema, saveReportRemarksWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { assessmentActorFrom } from "../../../../../utils/assessment";
import { saveReportRemarks } from "../../../../../utils/assessmentResults";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["assessment"],
    summary: "Save report remarks",
    description: "Conduct, interest and the class teacher's remark (class teachers and managers) and the head teacher's remark (managers only).",
    operationId: "saveReportRemarks",
    responses: {
      200: { description: "Saved remarks" },
      403: { description: "NOT_CLASS_TEACHER" },
      404: { description: "LEARNER_NOT_FOUND or PERIOD_NOT_FOUND" },
      422: { description: "LEARNER_NOT_IN_TERM" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: ReportRemarks }> => {
  const input = await readValidatedBody(event, saveReportRemarksWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const remarks = await withTenant(db, input.tenant_id, tx =>
    saveReportRemarks(tx, input.tenant_id, input, assessmentActorFrom(input)));
  return reportRemarksResponseSchema.parse({ data: remarks });
});
