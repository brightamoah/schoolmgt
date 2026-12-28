import type { LearnerListResponse } from "@athena/contracts";
import { learnerListQuerySchema, learnerListResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { countLearners, listLearners } from "../../../../../queries/student/learners";
import { getDatabase } from "../../../../../utils/db";
import { toLearnerListItem } from "../../../../../utils/studentMappers";

defineRouteMeta({
  openAPI: {
    tags: ["student"],
    summary: "List learners",
    description:
      "Learners of an institution by surname, paginated. Search matches names and admission numbers; filters: status, house, and the year, level or class of an active enrolment. Health notes are never listed.",
    operationId: "listLearners",
    responses: {
      200: { description: "A page of learners" },
    },
  },
});

export default defineHandler(async (event): Promise<LearnerListResponse> => {
  const query = await getValidatedQuery(event, learnerListQuerySchema.parse);
  const db = getDatabase(event);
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

  const { rows, total } = await withTenant(db, query.tenant_id, async tx => ({
    total: await countLearners(tx, query.tenant_id, query.institution_id, filters),
    rows: await listLearners(tx, query.tenant_id, query.institution_id, filters, {
      limit: query.page_size,
      offset: (query.page - 1) * query.page_size,
    }),
  }));

  return learnerListResponseSchema.parse({
    data: rows.map(row => toLearnerListItem(row, query.academic_year_id)),
    meta: { total, page: query.page, page_size: query.page_size },
  });
});
