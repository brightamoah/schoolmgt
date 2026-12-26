import type { AcademicYear } from "@athena/contracts";
import {
  academicPeriodParamsSchema,
  academicPeriodWithTenantInputSchema,
  academicYearResponseSchema,
} from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { findPeriod, updatePeriod } from "../../../../../../../../queries/academic/periods";
import { getDatabase } from "../../../../../../../../utils/db";
import { academicErrors, conflict } from "../../../../../../../../utils/errors";
import { assertPeriodFits } from "../../../../../../../../utils/periods";
import { loadYearDto, lockOpenYear } from "../../../../../../../../utils/years";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "Update an academic period",
    description: "Renames or re-dates a period inside its year. Returns the whole year.",
    operationId: "updateAcademicPeriod",
    responses: {
      200: { description: "Period updated" },
      404: { description: "YEAR_NOT_FOUND or PERIOD_NOT_FOUND" },
      409: { description: "YEAR_CLOSED, PERIOD_CLOSED, PERIOD_OUTSIDE_YEAR or PERIOD_OVERLAP" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: AcademicYear }> => {
  const { id, period_id: periodId } = await getValidatedRouterParams(event, academicPeriodParamsSchema.parse);
  const input = await readValidatedBody(event, academicPeriodWithTenantInputSchema.parse);
  const db = getDatabase(event);
  const tenantId = input.tenant_id;

  const year = await withTenant(db, tenantId, async (tx) => {
    const locked = await lockOpenYear(tx, tenantId, id);
    const period = await findPeriod(tx, tenantId, id, periodId);
    if (!period) throw academicErrors.periodNotFound();
    if (period.status === "closed") {
      throw conflict("PERIOD_CLOSED", "This period is closed and can no longer be changed.");
    }

    const dates = { startsOn: input.starts_on, endsOn: input.ends_on };
    await assertPeriodFits(tx, tenantId, locked, dates, periodId);
    await updatePeriod(tx, tenantId, id, periodId, { kind: input.kind, name: input.name, ...dates });

    return loadYearDto(tx, tenantId, id);
  });

  return academicYearResponseSchema.parse({ data: year });
});
