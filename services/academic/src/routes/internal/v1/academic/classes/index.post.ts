import type { ClassGroup } from "@athena/contracts";
import { classGroupListResponseSchema, createClassGroupWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { insertClasses, takenClassCodes } from "../../../../../queries/academic/classes";
import { listLevels } from "../../../../../queries/academic/levels";
import { assertClassReferences } from "../../../../../utils/classes";
import { getDatabase } from "../../../../../utils/db";
import { academicErrors, assertCodesFree, rethrowUnique } from "../../../../../utils/errors";
import { toClassGroup } from "../../../../../utils/mappers";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "Create classes",
    description: "Adds one or more classes to one academic year that is not closed, all of them or none.",
    operationId: "createClassGroup",
    responses: {
      201: { description: "Class created" },
      409: { description: "YEAR_CLOSED, CODES_TAKEN or CODE_TAKEN" },
      422: { description: "INVALID_REFERENCE" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: ClassGroup[] }> => {
  const input = await readValidatedBody(event, createClassGroupWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const { tenant_id: tenantId, institution_id: institutionId, items } = input;
  const academicYearId = items[0]!.academic_year_id;

  try {
    const rows = await withTenant(db, tenantId, async (tx) => {
      // Many classes share the same level and programme: check each combination once.
      const references = new Map(items.map(item => [`${item.level_id}:${item.programme_id}`, item]));
      for (const item of references.values()) {
        await assertClassReferences(tx, tenantId, institutionId, {
          academicYearId,
          levelId: item.level_id,
          programmeId: item.programme_id,
        });
      }
      assertCodesFree(await takenClassCodes(tx, tenantId, institutionId, academicYearId, items.map(item => item.code)));

      const added = await insertClasses(tx, items.map(item => ({
        tenantId,
        institutionId,
        academicYearId,
        levelId: item.level_id,
        programmeId: item.programme_id,
        campusId: item.campus_id,
        code: item.code,
        name: item.name,
        capacity: item.capacity,
        room: item.room,
        status: item.status,
      })));
      const levels = new Map((await listLevels(tx, tenantId, institutionId)).map(level => [level.id, level]));
      return added.map(row => ({ ...row, level: levels.get(row.levelId ?? "") ?? null }));
    });

    event.res.status = 201;
    return classGroupListResponseSchema.parse({
      data: rows.map(row => toClassGroup({ ...row, teachers: [], subjectTeachers: [] })),
    });
  }
  catch (error) {
    rethrowUnique(error, academicErrors.codeTaken);
  }
});
