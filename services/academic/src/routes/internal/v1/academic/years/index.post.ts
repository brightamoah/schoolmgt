import type { AcademicYear } from "@athena/contracts";
import { academicYearResponseSchema, createAcademicYearWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { insertPeriods } from "../../../../../queries/academic/periods";
import { insertYear } from "../../../../../queries/academic/years";
import { getDatabase } from "../../../../../utils/db";
import { academicErrors, rethrowUnique } from "../../../../../utils/errors";
import { loadYearDto } from "../../../../../utils/years";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "Create an academic year",
    description:
      "Creates a planned academic year. Its periods come with their own dates, so there can be vacations between them.",
    operationId: "createAcademicYear",
    responses: {
      201: { description: "Academic year created" },
      409: { description: "YEAR_NAME_TAKEN" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: AcademicYear }> => {
  const input = await readValidatedBody(event, createAcademicYearWithTenantRequestSchema.parse);

  const db = getDatabase(event);
  const tenantId = input.tenant_id;

  try {
    const year = await withTenant(db, tenantId, async (tx) => {
      const created = await insertYear(tx, {
        tenantId,
        institutionId: input.institution_id,
        name: input.name,
        startsOn: input.starts_on,
        endsOn: input.ends_on,
      });

      await insertPeriods(tx, input.periods.map((period, index) => ({
        tenantId,
        academicYearId: created.id,
        kind: period.kind,
        name: period.name,
        sequence: index + 1,
        startsOn: period.starts_on,
        endsOn: period.ends_on,
      })));

      return loadYearDto(tx, tenantId, created.id);
    });

    event.res.status = 201;
    return academicYearResponseSchema.parse({ data: year });
  }
  catch (error) {
    rethrowUnique(error, academicErrors.yearNameTaken);
  }
});
