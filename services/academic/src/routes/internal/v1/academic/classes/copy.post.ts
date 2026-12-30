import type { ClassGroup } from "@athena/contracts";
import { classGroupListResponseSchema, copyClassesWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { insertClasses, listClasses } from "../../../../../queries/academic/classes";
import { listLevels } from "../../../../../queries/academic/levels";
import { findYearHeader } from "../../../../../queries/academic/years";
import { getDatabase } from "../../../../../utils/db";
import { academicErrors, rethrowUnique } from "../../../../../utils/errors";
import { toClassGroup } from "../../../../../utils/mappers";
import { lockOpenYear } from "../../../../../utils/years";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "Copy classes to another year",
    description:
      "Creates the active classes of one year again in another year that is not closed. Classes whose code already exists there are left alone; teachers and learners are not copied.",
    operationId: "copyClasses",
    responses: {
      201: { description: "The new classes" },
      404: { description: "YEAR_NOT_FOUND" },
      409: { description: "NO_CLASSES_TO_COPY or YEAR_CLOSED" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: ClassGroup[] }> => {
  const input = await readValidatedBody(event, copyClassesWithTenantRequestSchema.parse);
  const { tenant_id: tenantId, institution_id: institutionId } = input;

  try {
    const rows = await withTenant(getDatabase(event), tenantId, async (tx) => {
      const from = await findYearHeader(tx, tenantId, input.from_year_id);
      const to = await lockOpenYear(tx, tenantId, input.to_year_id);
      if (from?.institutionId !== institutionId || to.institutionId !== institutionId) throw academicErrors.yearNotFound();

      const existing = new Set((await listClasses(tx, tenantId, institutionId, to.id)).map(item => item.code));
      const missing = (await listClasses(tx, tenantId, institutionId, from.id))
        .filter(item => item.status === "active" && !existing.has(item.code));
      if (missing.length === 0) throw academicErrors.nothingToCopy();

      const added = await insertClasses(tx, missing.map(item => ({
        tenantId,
        institutionId,
        academicYearId: to.id,
        levelId: item.levelId,
        programmeId: item.programmeId,
        campusId: item.campusId,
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
