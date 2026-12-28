import type { LearnerExportResponse } from "@athena/contracts";
import { LEARNER_EXPORT_LIMIT, learnerExportResponseSchema, learnerExportWithTenantQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { countLearners, listLearnersForExport } from "../../../../../queries/student/learners";
import { getDatabase } from "../../../../../utils/db";
import { toLearnerExportItem } from "../../../../../utils/studentMappers";

defineRouteMeta({
  openAPI: {
    tags: ["student"],
    summary: "Export learners",
    description:
      "Every learner a filter finds (at most 5000) with their guardians, by surname. Health notes are left out.",
    operationId: "exportLearners",
    responses: {
      200: { description: "Learners and how many the filter finds" },
    },
  },
});

export default defineHandler(async (event): Promise<LearnerExportResponse> => {
  const query = await getValidatedQuery(event, learnerExportWithTenantQuerySchema.parse);
  const filters = {
    search: query.search,
    status: query.status,
    sex: query.sex,
    houseId: query.house_id,
    academicYearId: query.academic_year_id,
    levelId: query.level_id,
    classGroupId: query.class_group_id,
    notEnrolledInYearId: query.not_enrolled_in_year_id,
  };
  const { rows, total } = await withTenant(getDatabase(event), query.tenant_id, async tx => ({
    total: await countLearners(tx, query.tenant_id, query.institution_id, filters),
    rows: await listLearnersForExport(tx, query.tenant_id, query.institution_id, filters, LEARNER_EXPORT_LIMIT),
  }));
  return learnerExportResponseSchema.parse({
    data: rows.map(row => toLearnerExportItem(row, query.academic_year_id)),
    meta: { total },
  });
});
