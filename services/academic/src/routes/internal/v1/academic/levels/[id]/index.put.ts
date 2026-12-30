import type { EducationLevel } from "@athena/contracts";
import {
  educationLevelResponseSchema,
  idParamsSchema,
  updateEducationLevelWithTenantRequestSchema,
} from "@athena/contracts";

import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { updateLevel } from "../../../../../../queries/academic/levels";
import { getDatabase } from "../../../../../../utils/db";
import { academicErrors, rethrowUnique } from "../../../../../../utils/errors";
import { toEducationLevel } from "../../../../../../utils/mappers";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "Update an education level",
    description: "Changes the code, name, age range or active flag of a level.",
    operationId: "updateEducationLevel",
    responses: {
      200: { description: "Education level updated" },
      404: { description: "LEVEL_NOT_FOUND" },
      409: { description: "CODE_TAKEN" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: EducationLevel }> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, updateEducationLevelWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const tenantId = input.tenant_id;

  try {
    const level = await withTenant(db, tenantId, tx =>
      updateLevel(tx, tenantId, id, {
        code: input.code,
        name: input.name,
        ageFrom: input.age_from,
        ageTo: input.age_to,
        stage: input.stage,
        teachingMode: input.teaching_mode,
        externalExam: input.external_exam,
        isActive: input.is_active,
      }));
    if (!level) throw academicErrors.levelNotFound();

    return educationLevelResponseSchema.parse({
      data: toEducationLevel(level),
    });
  }
  catch (error) {
    rethrowUnique(error, academicErrors.codeTaken);
  }
});
