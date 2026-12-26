import type { SchoolDashboard } from "@athena/contracts";
import { dashboardWithTenantQuerySchema, schoolDashboardResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { loadSchoolDashboard } from "../../../../utils/dashboard";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "School dashboard",
    description:
      "Academic summary, learner breakdown and attendance (today and a trend) for one school, in one transaction. The portal asks only for the sections the user may see.",
    operationId: "getSchoolDashboard",
    responses: {
      200: { description: "Dashboard sections" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: SchoolDashboard }> => {
  const query = await getValidatedQuery(event, dashboardWithTenantQuerySchema.parse);
  const db = getDatabase(event);
  const data = await withTenant(db, query.tenant_id, tx => loadSchoolDashboard(tx, query));
  return schoolDashboardResponseSchema.parse({ data });
});
