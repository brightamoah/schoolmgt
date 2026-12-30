import type { ClassGroup } from "@athena/contracts";
import { classGroupResponseSchema, idParamsSchema, setClassTeachersWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { findClass, replaceClassTeachers, replaceSubjectTeachers } from "../../../../../../queries/academic/classes";
import { listCourses } from "../../../../../../queries/academic/courses";
import { insertTeachers } from "../../../../../../queries/academic/teachers";
import { getDatabase } from "../../../../../../utils/db";
import { academicErrors, assessmentErrors } from "../../../../../../utils/errors";
import { toClassGroup } from "../../../../../../utils/mappers";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "Set class teachers",
    description: "Replaces the class teachers (at most one lead) and the subject teachers of a class.",
    operationId: "setClassTeachers",
    responses: {
      200: { description: "Teachers updated" },
      404: { description: "CLASS_NOT_FOUND or COURSE_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: ClassGroup }> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, setClassTeachersWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const tenantId = input.tenant_id;

  const row = await withTenant(db, tenantId, async (tx) => {
    const classGroup = await findClass(tx, tenantId, id);
    if (!classGroup) throw academicErrors.classNotFound();
    if (input.subject_teachers.length > 0) {
      const courses = await listCourses(tx, tenantId, classGroup.institutionId);
      const known = new Set(courses.map(course => course.id));
      if (input.subject_teachers.some(teacher => !known.has(teacher.course_id))) throw assessmentErrors.courseNotFound();
    }

    await insertTeachers(tx, tenantId, classGroup.institutionId, [
      ...input.teachers,
      ...input.subject_teachers,
    ].map(teacher => teacher.user_id));
    await replaceClassTeachers(
      tx,
      tenantId,
      id,
      input.teachers.map(teacher => ({ userId: teacher.user_id, role: teacher.role })),
    );
    await replaceSubjectTeachers(
      tx,
      tenantId,
      id,
      input.subject_teachers.map(teacher => ({ userId: teacher.user_id, courseId: teacher.course_id })),
    );
    return findClass(tx, tenantId, id);
  });
  if (!row) throw academicErrors.classNotFound();

  return classGroupResponseSchema.parse({
    data: toClassGroup(row),
  });
});
