import { applicationListResponseSchema, applicationListWithTenantQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { pageApplications } from "../../../../../queries/admissions/applications";
import { toApplicationSummary } from "../../../../../utils/admissions";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["admissions"],
    summary: "Applications, filtered and paginated",
    operationId: "listApplications",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, applicationListWithTenantQuerySchema.parse);
  const db = getDatabase(event);
  const { rows, counts } = await withTenant(db, query.tenant_id, tx => pageApplications(tx, query));
  const byStatus = Object.fromEntries(counts.map(row => [row.status, row.count]));
  const total = query.status
    ? byStatus[query.status] ?? 0
    : counts.reduce((sum, row) => sum + row.count, 0);
  return applicationListResponseSchema.parse({
    data: rows.map(toApplicationSummary),
    meta: { total, page: query.page, page_size: query.page_size },
    counts: byStatus,
  });
});
