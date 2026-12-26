import type { Course } from "@athena/contracts";
import { courseResponseSchema, idParamsSchema, updateCourseWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { updateCourse } from "../../../../../../queries/academic/courses";
import { getDatabase } from "../../../../../../utils/db";
import { academicErrors, rethrowUnique } from "../../../../../../utils/errors";
import { numberToNumeric, toCourse } from "../../../../../../utils/mappers";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "Update a course or subject",
    description: "Changes a course's details or status (draft, active, archived).",
    operationId: "updateCourse",
    responses: {
      200: { description: "Course updated" },
      404: { description: "COURSE_NOT_FOUND" },
      409: { description: "CODE_TAKEN" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: Course }> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, updateCourseWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const tenantId = input.tenant_id;

  try {
    const row = await withTenant(db, tenantId, tx =>
      updateCourse(tx, tenantId, id, {
        code: input.code,
        name: input.name,
        description: input.description,
        department: input.department,
        credits: numberToNumeric(input.credits),
        status: input.status,
      }));
    if (!row) throw academicErrors.courseNotFound();

    return courseResponseSchema.parse({
      data: toCourse(row),
    });
  }
  catch (error) {
    rethrowUnique(error, academicErrors.codeTaken);
  }
});
