import type { EducationLevel } from "@athena/contracts";
import { createEducationLevelWithTenantRequestSchema, educationLevelListResponseSchema } from "@athena/contracts";

import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { insertLevels, nextLevelSequence, takenLevelCodes } from "../../../../../queries/academic/levels";
import { getDatabase } from "../../../../../utils/db";
import { academicErrors, assertCodesFree, rethrowUnique } from "../../../../../utils/errors";
import { toEducationLevel } from "../../../../../utils/mappers";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "Create education levels",
    description: "Adds one or more levels to the end of the list, all of them or none.",
    operationId: "createEducationLevel",
    responses: {
      201: { description: "Education level created" },
      409: { description: "CODES_TAKEN or CODE_TAKEN" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: EducationLevel[] }> => {
  const input = await readValidatedBody(event, createEducationLevelWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const { tenant_id: tenantId, institution_id: institutionId, items } = input;

  try {
    const rows = await withTenant(db, tenantId, async (tx) => {
      assertCodesFree(await takenLevelCodes(tx, tenantId, institutionId, items.map(item => item.code)));
      const next = await nextLevelSequence(tx, tenantId, institutionId);
      return insertLevels(tx, items.map((item, index) => ({
        tenantId,
        institutionId,
        code: item.code,
        name: item.name,
        ageFrom: item.age_from,
        ageTo: item.age_to,
        stage: item.stage,
        teachingMode: item.teaching_mode,
        externalExam: item.external_exam,
        isActive: item.is_active,
        sequence: next + index,
      })));
    });

    event.res.status = 201;
    return educationLevelListResponseSchema.parse({
      data: rows.map(toEducationLevel),
    });
  }
  catch (error) {
    rethrowUnique(error, academicErrors.codeTaken);
  }
});
