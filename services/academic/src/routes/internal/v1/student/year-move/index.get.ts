import type { YearMoveOverview } from "@athena/contracts";
import { yearMoveOverviewResponseSchema, yearMoveWithTenantQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { getDatabase } from "../../../../../utils/db";
import { loadYearMove } from "../../../../../utils/yearMove";

defineRouteMeta({
  openAPI: {
    tags: ["student"],
    summary: "Progress of moving learners to a new year",
    description: "How many learners each class still has to move, how many already moved, and how full the new classes are.",
    operationId: "getYearMove",
    responses: {
      200: { description: "Progress by class" },
      404: { description: "YEAR_NOT_FOUND" },
      422: { description: "YEAR_ORDER" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: YearMoveOverview }> => {
  const query = await getValidatedQuery(event, yearMoveWithTenantQuerySchema.parse);
  const overview = await withTenant(getDatabase(event), query.tenant_id, tx => loadYearMove(tx, query.tenant_id, query));
  return yearMoveOverviewResponseSchema.parse({ data: overview });
});
