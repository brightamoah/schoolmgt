import type { Course } from "@athena/contracts";
import { courseListResponseSchema, createCourseWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { insertCourses, takenCourseCodes } from "../../../../../queries/academic/courses";
import { getDatabase } from "../../../../../utils/db";
import { academicErrors, assertCodesFree, rethrowUnique } from "../../../../../utils/errors";
import { numberToNumeric, toCourse } from "../../../../../utils/mappers";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "Create courses or subjects",
    description: "Adds one or more subjects or courses to an institution, all of them or none.",
    operationId: "createCourse",
    responses: {
      201: { description: "Course created" },
      409: { description: "CODES_TAKEN or CODE_TAKEN" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: Course[] }> => {
  const input = await readValidatedBody(event, createCourseWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const { tenant_id: tenantId, institution_id: institutionId, items } = input;

  try {
    const rows = await withTenant(db, tenantId, async (tx) => {
      assertCodesFree(await takenCourseCodes(tx, tenantId, institutionId, items.map(item => item.code)));
      return insertCourses(tx, items.map(item => ({
        tenantId,
        institutionId,
        code: item.code,
        name: item.name,
        description: item.description,
        department: item.department,
        credits: numberToNumeric(item.credits),
        status: item.status,
      })));
    });

    event.res.status = 201;
    return courseListResponseSchema.parse({
      data: rows.map(toCourse),
    });
  }
  catch (error) {
    rethrowUnique(error, academicErrors.codeTaken);
  }
});
