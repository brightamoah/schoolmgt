import type { AcademicYear } from "@athena/contracts";
import { academicPeriodWithTenantInputSchema, academicYearResponseSchema, idParamsSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { insertPeriods, nextPeriodSequence } from "../../../../../../../queries/academic/periods";
import { getDatabase } from "../../../../../../../utils/db";
import { assertPeriodFits } from "../../../../../../../utils/periods";
import { loadYearDto, lockOpenYear } from "../../../../../../../utils/years";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "Add an academic period",
    description: "Adds a planned period to a year. Returns the whole year.",
    operationId: "createAcademicPeriod",
    responses: {
      201: { description: "Period added" },
      404: { description: "YEAR_NOT_FOUND" },
      409: { description: "YEAR_CLOSED, PERIOD_OUTSIDE_YEAR or PERIOD_OVERLAP" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: AcademicYear }> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, academicPeriodWithTenantInputSchema.parse);
  const db = getDatabase(event);
  const tenantId = input.tenant_id;

  const year = await withTenant(db, tenantId, async (tx) => {
    const locked = await lockOpenYear(tx, tenantId, id);
    const dates = { startsOn: input.starts_on, endsOn: input.ends_on };
    await assertPeriodFits(tx, tenantId, locked, dates);

    await insertPeriods(tx, [
      {
        tenantId,
        academicYearId: id,
        kind: input.kind,
        name: input.name,
        sequence: await nextPeriodSequence(tx, tenantId, id),
        ...dates,
      },
    ]);

    return loadYearDto(tx, tenantId, id);
  });

  event.res.status = 201;
  return academicYearResponseSchema.parse({ data: year });
});
