import type { AcademicYear } from "@athena/contracts";
import {
  academicYearResponseSchema,
  idParamsSchema,
  updateAcademicYearWithTenantRequestSchema,
} from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { listYearPeriods } from "../../../../../../queries/academic/periods";
import { updateYear } from "../../../../../../queries/academic/years";
import { periodsOutsideYear } from "../../../../../../utils/calendarRules";
import { getDatabase } from "../../../../../../utils/db";
import { academicErrors, conflict, rethrowUnique } from "../../../../../../utils/errors";
import { saveYearPeriods } from "../../../../../../utils/periods";
import { loadYearDto, lockOpenYear } from "../../../../../../utils/years";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "Update an academic year",
    description:
      "Renames or re-dates a year, and saves all its periods when they are sent. Without them, the existing periods must stay inside the new dates.",
    operationId: "updateAcademicYear",
    responses: {
      200: { description: "Academic year updated" },
      404: { description: "YEAR_NOT_FOUND" },
      409: {
        description:
          "YEAR_CLOSED, YEAR_CHANGED, PERIODS_OUTSIDE_YEAR, PERIOD_CLOSED, PERIOD_STARTED, PERIOD_IN_USE or YEAR_NAME_TAKEN",
      },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: AcademicYear }> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, updateAcademicYearWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const tenantId = input.tenant_id;

  try {
    const year = await withTenant(db, tenantId, async (tx) => {
      await lockOpenYear(tx, tenantId, id);

      const dates = { startsOn: input.starts_on, endsOn: input.ends_on };
      if (input.periods) {
        await saveYearPeriods(tx, tenantId, id, input.periods, input.removed_period_ids);
      }
      else {
        const outside = periodsOutsideYear(dates, await listYearPeriods(tx, tenantId, id));
        if (outside.length > 0) {
          throw conflict(
            "PERIODS_OUTSIDE_YEAR",
            "Some periods fall outside the new dates. Adjust or remove those periods first.",
            {
              names: outside.map(period => period.name),
            },
          );
        }
      }

      await updateYear(tx, tenantId, id, { name: input.name, ...dates });
      return loadYearDto(tx, tenantId, id);
    });

    return academicYearResponseSchema.parse({ data: year });
  }
  catch (error) {
    rethrowUnique(error, academicErrors.yearNameTaken);
  }
});
