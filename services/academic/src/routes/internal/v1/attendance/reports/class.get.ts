import type { ClassReport } from "@athena/contracts";
import { classReportResponseSchema, classReportWithTenantQuerySchema } from "@athena/contracts";

import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { actorFrom, loadClassReport } from "../../../../../utils/attendance";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["attendance"],
    summary: "Class attendance report",
    description: "Counts and attendance rate per learner of a class, or of every class of a year, over a date range, from submitted registers, with learners at or below the school's low-attendance rate flagged.",
    operationId: "getClassAttendanceReport",
    responses: {
      200: { description: "Report" },
      403: { description: "NOT_CLASS_TEACHER" },
      404: { description: "CLASS_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: ClassReport }> => {
  const query = await getValidatedQuery(event, classReportWithTenantQuerySchema.parse);
  const db = getDatabase(event);
  const report = await withTenant(db, query.tenant_id, tx =>
    loadClassReport(
      tx,
      query.tenant_id,
      {
        institutionId: query.institution_id,
        classGroupId: query.class_group_id,
        academicYearId: query.academic_year_id,
      },
      query,
      actorFrom(query),
    ));
  return classReportResponseSchema.parse({ data: report });
});
