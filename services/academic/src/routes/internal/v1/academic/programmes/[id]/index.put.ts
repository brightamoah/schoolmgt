import type { Programme } from "@athena/contracts";
import { idParamsSchema, programmeResponseSchema, updateProgrammeWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { updateProgramme } from "../../../../../../queries/academic/programmes";
import { getDatabase } from "../../../../../../utils/db";
import { academicErrors, rethrowUnique } from "../../../../../../utils/errors";
import { numberToNumeric, toProgramme } from "../../../../../../utils/mappers";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "Update a programme",
    description: "Changes a programme's details or status (draft, active, archived).",
    operationId: "updateProgramme",
    responses: {
      200: { description: "Programme updated" },
      404: { description: "PROGRAMME_NOT_FOUND" },
      409: { description: "CODE_TAKEN" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: Programme }> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, updateProgrammeWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const tenantId = input.tenant_id;

  try {
    const row = await withTenant(db, tenantId, tx =>
      updateProgramme(tx, tenantId, id, {
        code: input.code,
        name: input.name,
        description: input.description,
        award: input.award,
        durationPeriods: input.duration_periods,
        creditsRequired: numberToNumeric(input.credits_required),
        status: input.status,
      }));
    if (!row) throw academicErrors.programmeNotFound();

    return programmeResponseSchema.parse({
      data: toProgramme(row),
    });
  }
  catch (error) {
    rethrowUnique(error, academicErrors.codeTaken);
  }
});
