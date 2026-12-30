import type { EducationStage } from "./systems";
import { z } from "zod";
import { apiEnvelopeSchema, tenantScopeSchema, uuidV7Schema } from "../common";

/**
 * How a level is taught. Mirrors `academic.teaching_mode`:
 * - `class_teacher`: one teacher takes the class for every subject, as in most nurseries and primary schools.
 *   Somebody else can still take single subjects, such as French.
 * - `subject_teachers`: each subject has its own teacher. The class teacher looks after registers and remarks, and
 *   the subjects nobody was given.
 */
export const teachingModeSchema = z.enum(["class_teacher", "subject_teachers"]);
export type TeachingMode = z.infer<typeof teachingModeSchema>;

const SUBJECT_STAGES: ReadonlySet<EducationStage> = new Set([
  "lower_secondary",
  "upper_secondary",
  "sixth_form",
  "tertiary",
  "vocational",
]);

/** How a stage is usually taught. Schools can choose otherwise for each level. */
export function usualTeachingMode(stage: EducationStage | null | undefined): TeachingMode {
  return stage && SUBJECT_STAGES.has(stage)
    ? "subject_teachers"
    : "class_teacher";
}

export interface ClassTeaching {
  teaching_mode?: TeachingMode | undefined;
  teachers: { user_id: string }[];
  subject_teachers: { user_id: string; course_id: string }[];
}

/** Whether somebody teaches a subject to a class, and so may set and mark its work. */
export function teachesCourse(classGroup: ClassTeaching, userId: string, courseId: string): boolean {
  const own = classGroup.subject_teachers.filter(teacher => teacher.course_id === courseId);
  if (own.some(teacher => teacher.user_id === userId)) return true;
  // A subject without a teacher stays with the class teacher, so that nobody is locked out.
  return classGroup.teachers.some(teacher => teacher.user_id === userId)
    && (classGroup.teaching_mode !== "subject_teachers" || own.length === 0);
}

/** Who usually teaches a subject to a class: its own teacher, else the (lead) class teacher. */
export function usualTeacher(classGroup: ClassTeaching, courseId: string): string | null {
  return classGroup.subject_teachers.find(teacher => teacher.course_id === courseId)?.user_id
    ?? (classGroup.teaching_mode === "subject_teachers"
      ? null
      : classGroup.teachers[0]?.user_id ?? null);
}

/** Somebody who teaches at a school, with the subjects they can teach. Names come from identity. */
export const teacherSchema = z.object({
  user_id: uuidV7Schema,
  course_ids: z.array(uuidV7Schema),
});
export type Teacher = z.infer<typeof teacherSchema>;
export const teacherListResponseSchema = apiEnvelopeSchema(z.array(teacherSchema));

export const addTeachersRequestSchema = z.object({
  institution_id: uuidV7Schema,
  user_ids: z.array(uuidV7Schema).min(1).max(200).transform(ids => [
    ...new Set(ids),
  ]),
});
export const addTeachersWithTenantRequestSchema = addTeachersRequestSchema.extend(tenantScopeSchema.shape);

const uniqueIds = z.array(uuidV7Schema).max(300).transform(ids => [
  ...new Set(ids),
]);

/** The subjects somebody can teach, and what they teach in one year. The year's lists replace the earlier ones. */
export const saveTeacherRequestSchema = z.object({
  institution_id: uuidV7Schema,
  course_ids: uniqueIds,
  year: z
    .object({
      academic_year_id: uuidV7Schema,
      /** Classes they are class teacher of. */
      class_ids: uniqueIds,
      subjects: z
        .array(z.object({ class_group_id: uuidV7Schema, course_id: uuidV7Schema }))
        .max(1000)
        .transform(items => [
          ...new Map(items.map(item => [`${item.class_group_id}:${item.course_id}`, item])).values(),
        ]),
    })
    .nullable(),
});
export type SaveTeacherInput = z.infer<typeof saveTeacherRequestSchema>;
export const saveTeacherWithTenantRequestSchema = saveTeacherRequestSchema.extend(tenantScopeSchema.shape);
