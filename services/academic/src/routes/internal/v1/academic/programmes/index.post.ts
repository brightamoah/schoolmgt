import type { Programme } from "@athena/contracts";
import { createProgrammeWithTenantRequestSchema, programmeListResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { insertProgrammes, takenProgrammeCodes } from "../../../../../queries/academic/programmes";
import { getDatabase } from "../../../../../utils/db";
import { academicErrors, assertCodesFree, rethrowUnique } from "../../../../../utils/errors";
import { numberToNumeric, toProgramme } from "../../../../../utils/mappers";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "Create programmes",
    description: "Adds one or more programmes to an institution, all of them or none.",
    operationId: "createProgramme",
    responses: {
      201: { description: "Programme created" },
      409: { description: "CODES_TAKEN or CODE_TAKEN" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: Programme[] }> => {
  const input = await readValidatedBody(event, createProgrammeWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const { tenant_id: tenantId, institution_id: institutionId, items } = input;

  try {
    const rows = await withTenant(db, tenantId, async (tx) => {
      assertCodesFree(await takenProgrammeCodes(tx, tenantId, institutionId, items.map(item => item.code)));
      return insertProgrammes(tx, items.map(item => ({
        tenantId,
        institutionId,
        code: item.code,
        name: item.name,
        description: item.description,
        award: item.award,
        durationPeriods: item.duration_periods,
        creditsRequired: numberToNumeric(item.credits_required),
        status: item.status,
      })));
    });

    event.res.status = 201;
    return programmeListResponseSchema.parse({
      data: rows.map(toProgramme),
    });
  }
  catch (error) {
    rethrowUnique(error, academicErrors.codeTaken);
  }
});
