import type { ClassGroup } from "@athena/contracts";
import { classGroupResponseSchema, idParamsSchema, updateClassGroupWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { findClass, updateClass } from "../../../../../../queries/academic/classes";
import { assertClassReferences } from "../../../../../../utils/classes";
import { getDatabase } from "../../../../../../utils/db";
import { academicErrors, rethrowUnique } from "../../../../../../utils/errors";
import { toClassGroup } from "../../../../../../utils/mappers";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "Update a class",
    description: "Changes a class's year, level, programme, campus, code, name, capacity, room or status.",
    operationId: "updateClassGroup",
    responses: {
      200: { description: "Class updated" },
      404: { description: "CLASS_NOT_FOUND" },
      409: { description: "YEAR_CLOSED or CODE_TAKEN" },
      422: { description: "INVALID_REFERENCE" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: ClassGroup }> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, updateClassGroupWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const tenantId = input.tenant_id;

  try {
    const row = await withTenant(db, tenantId, async (tx) => {
      const current = await findClass(tx, tenantId, id);
      if (!current) throw academicErrors.classNotFound();

      await assertClassReferences(tx, tenantId, current.institutionId, {
        academicYearId: input.academic_year_id,
        levelId: input.level_id,
        programmeId: input.programme_id,
      });

      await updateClass(tx, tenantId, id, {
        academicYearId: input.academic_year_id,
        levelId: input.level_id,
        programmeId: input.programme_id,
        campusId: input.campus_id,
        code: input.code,
        name: input.name,
        capacity: input.capacity,
        room: input.room,
        status: input.status,
      });
      return findClass(tx, tenantId, id);
    });
    if (!row) throw academicErrors.classNotFound();

    return classGroupResponseSchema.parse({
      data: toClassGroup(row),
    });
  }
  catch (error) {
    rethrowUnique(error, academicErrors.codeTaken);
  }
});
