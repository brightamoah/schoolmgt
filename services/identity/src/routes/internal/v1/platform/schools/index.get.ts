import type { PlatformSchoolListResponse } from "@athena/contracts";
import { platformSchoolListWithSessionQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { countSchools, listSchools } from "../../../../../queries/tenant/schools";
import { getDatabase } from "../../../../../utils/db";
import { toContainsPattern } from "../../../../../utils/people";
import { requirePlatformAdmin, requireSchoolHostSuffix, toPlatformSchool } from "../../../../../utils/platform";

defineRouteMeta({
  openAPI: {
    tags: ["platform"],
    summary: "Every school on the system",
    operationId: "listSchools",
    responses: {
      200: { description: "Success" },
      403: { description: "FORBIDDEN or PLATFORM_TWO_FACTOR_REQUIRED" },
      503: { description: "SCHOOL_ADDRESS_NOT_SET" },
    },
  },
});

export default defineHandler(async (event): Promise<PlatformSchoolListResponse> => {
  const query = await getValidatedQuery(event, platformSchoolListWithSessionQuerySchema.parse);
  const search = toContainsPattern(query.search);

  return withTenant(getDatabase(event), query.tenant_id, async (tx) => {
    await requirePlatformAdmin(tx, query.session_id, query.tenant_id);
    const suffix = requireSchoolHostSuffix();
    const schools = await listSchools(tx, {
      search,
      limit: query.page_size,
      offset: (query.page - 1) * query.page_size,
    });
    return {
      data: schools.map(toPlatformSchool),
      meta: {
        total: await countSchools(tx, search),
        page: query.page,
        page_size: query.page_size,
      },
      host_suffix: suffix,
    };
  });
});
