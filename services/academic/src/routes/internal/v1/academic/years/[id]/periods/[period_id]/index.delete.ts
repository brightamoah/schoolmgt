import type { OkResponse } from "@athena/contracts";
import { academicPeriodParamsSchema, okResponseSchema, tenantScopeSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { deletePlannedPeriod, findPeriod, listPeriodUses } from "../../../../../../../../queries/academic/periods";
import { lockYear } from "../../../../../../../../queries/academic/years";
import { getDatabase } from "../../../../../../../../utils/db";
import { academicErrors, recordInUse } from "../../../../../../../../utils/errors";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "Delete an academic period",
    description: "Deletes a planned period that nothing uses. Active and closed periods are kept for history.",
    operationId: "deleteAcademicPeriod",
    responses: {
      200: { description: "Period deleted" },
      404: { description: "YEAR_NOT_FOUND or PERIOD_NOT_FOUND" },
      409: { description: "PERIOD_STARTED or IN_USE" },
    },
  },
});

export default defineHandler(async (event): Promise<OkResponse> => {
  const { id, period_id: periodId } = await getValidatedRouterParams(event, academicPeriodParamsSchema.parse);
  const { tenant_id: tenantId } = await getValidatedQuery(event, tenantScopeSchema.parse);
  const db = getDatabase(event);

  await withTenant(db, tenantId, async (tx) => {
    if (!(await lockYear(tx, tenantId, id))) throw academicErrors.yearNotFound();

    const period = await findPeriod(tx, tenantId, id, periodId);
    if (!period) throw academicErrors.periodNotFound();
    if (period.status !== "planned") throw academicErrors.periodStarted(period.name);

    const uses = await listPeriodUses(tx, tenantId, periodId);
    if (uses.length > 0) throw recordInUse(uses);
    if (!(await deletePlannedPeriod(tx, tenantId, id, periodId))) throw academicErrors.periodStarted(period.name);
  });

  return okResponseSchema.parse({ ok: true });
});
