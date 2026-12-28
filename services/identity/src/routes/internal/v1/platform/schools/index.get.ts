import type { PlatformSchoolListResponse } from "@athena/contracts";
import { platformSchoolListWithSessionQuerySchema } from "@athena/contracts";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { countSchools, listSchools } from "../../../../../queries/tenant/schools";
import { requireOperator } from "../../../../../utils/console";
import { getDatabase } from "../../../../../utils/db";
import { toContainsPattern } from "../../../../../utils/people";
import { requireSchoolHostSuffix, toPlatformSchool } from "../../../../../utils/platform";

defineRouteMeta({
  openAPI: {
    tags: ["platform"],
    summary: "Every school on the system",
    operationId: "listSchools",
    responses: {
      200: { description: "Success" },
      401: { description: "CONSOLE_SESSION_INVALID" },
      503: { description: "SCHOOL_ADDRESS_NOT_SET" },
    },
  },
});

export default defineHandler(async (event): Promise<PlatformSchoolListResponse> => {
  const query = await getValidatedQuery(event, platformSchoolListWithSessionQuerySchema.parse);
  const search = toContainsPattern(query.search);

  const db = getDatabase(event);
  await requireOperator(db, query.session_id);
  const suffix = requireSchoolHostSuffix();
  const schools = await listSchools(db, {
    search,
    limit: query.page_size,
    offset: (query.page - 1) * query.page_size,
  });

  return {
    data: schools.map(toPlatformSchool),
    meta: {
      total: await countSchools(db, search),
      page: query.page,
      page_size: query.page_size,
    },
    host_suffix: suffix,
  };
});
