import type { EducationLevel } from "@athena/contracts";
import { educationLevelListResponseSchema, levelTemplateWithTenantRequestSchema } from "@athena/contracts";

import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { countLevels, insertLevels, listLevels } from "../../../../../queries/academic/levels";
import { getDatabase } from "../../../../../utils/db";
import { conflict, rethrowUnique } from "../../../../../utils/errors";
import { toEducationLevel } from "../../../../../utils/mappers";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "Create an institution's first set of levels",
    description:
      "Inserts the levels the admin confirmed from the education-system suggestions (for example Creche, Nursery 1–2, KG 1–2, Basic 1–9), in order. Only allowed while the institution has no levels.",
    operationId: "applyEducationLevelTemplate",
    responses: {
      201: { description: "Levels created" },
      409: { description: "LEVELS_EXIST" },
    },
  },
});

function levelsExist() {
  return conflict(
    "LEVELS_EXIST",
    "This institution already has levels. Add or edit levels one by one instead.",
  );
}

export default defineHandler(async (event): Promise<{ data: EducationLevel[] }> => {
  const input = await readValidatedBody(event, levelTemplateWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const tenantId = input.tenant_id;
  const institutionId = input.institution_id;

  try {
    const levels = await withTenant(db, tenantId, async (tx) => {
      if ((await countLevels(tx, tenantId, institutionId)) > 0) throw levelsExist();

      await insertLevels(
        tx,
        input.levels.map((level, index) => ({
          code: level.code,
          name: level.name,
          ageFrom: level.age_from,
          ageTo: level.age_to,
          stage: level.stage,
          externalExam: level.external_exam,
          tenantId,
          institutionId,
          isActive: true,
          sequence: index + 1,
        })),
      );

      return listLevels(tx, tenantId, institutionId);
    });

    event.res.status = 201;
    return educationLevelListResponseSchema.parse({
      data: levels.map(toEducationLevel),
    });
  }
  catch (error) {
    // A concurrent template request inserted the same codes first.
    rethrowUnique(error, levelsExist);
  }
});
