import { z } from "zod";
import {
  apiEnvelopeSchema,
  catalogCodeSchema,
  institutionScopeSchema,
  optionalTextSchema,
  tenantScopeSchema,
  uuidV7Schema,
} from "../common";
import { levelDraftSchema, newItemsSchema, programmeDraftSchema, uniqueCodes } from "./drafts";
import { educationStageSchema } from "./systems";
import { teachingModeSchema } from "./teachers";

/** Mirrors `academic.catalog_status`. */
export const catalogStatusSchema = z.enum(["draft", "active", "archived"]);
export type CatalogStatus = z.infer<typeof catalogStatusSchema>;

/** Mirrors `academic.class_status`. */
export const classStatusSchema = z.enum(["active", "archived"]);
export type ClassStatus = z.infer<typeof classStatusSchema>;

/** Mirrors `academic.class_teacher_role`. */
export const classTeacherRoleSchema = z.enum(["lead", "co_teacher", "assistant"]);
export type ClassTeacherRole = z.infer<typeof classTeacherRoleSchema>;

const optionalAge = z.number().int().min(0).max(99).nullish().transform(value => value ?? null);

// ── Education levels ────────────────────────────────────────────────────────────────────────────

export const educationLevelSchema = z.object({
  id: uuidV7Schema,
  institution_id: uuidV7Schema,
  code: z.string().min(1),
  name: z.string().min(1),
  sequence: z.number().int(),
  age_from: z.number().int().nullable(),
  age_to: z.number().int().nullable(),
  stage: educationStageSchema.nullable(),
  /** Null: taught the usual way for its stage. */
  teaching_mode: teachingModeSchema.nullable(),
  external_exam: z.string().nullable(),
  is_active: z.boolean(),
});

export type EducationLevel = z.infer<typeof educationLevelSchema>;

export const educationLevelListResponseSchema = apiEnvelopeSchema(z.array(educationLevelSchema));
export const educationLevelResponseSchema = apiEnvelopeSchema(educationLevelSchema);

const levelFields = {
  code: catalogCodeSchema,
  name: z.string().trim().min(1).max(80),
  age_from: optionalAge,
  age_to: optionalAge,
  stage: educationStageSchema.nullish().transform(value => value ?? null),
  teaching_mode: teachingModeSchema.nullish().transform(value => value ?? null),
  external_exam: optionalTextSchema(60),
  is_active: z.boolean().default(true),
};

function agesInOrder(value: { age_from: number | null; age_to: number | null }): boolean {
  return value.age_from === null || value.age_to === null || value.age_to >= value.age_from;
}

const agesIssue = {
  message: "The upper age must not be below the lower age.",
  path: ["age_to"],
};

export const educationLevelInputSchema = z.object(levelFields).refine(agesInOrder, agesIssue);
export type EducationLevelInput = z.infer<typeof educationLevelInputSchema>;

export const createEducationLevelRequestSchema = z.object({
  institution_id: uuidV7Schema,
  items: newItemsSchema(educationLevelInputSchema),
});
export const createEducationLevelWithTenantRequestSchema = createEducationLevelRequestSchema.extend(tenantScopeSchema.shape);
export const updateEducationLevelWithTenantRequestSchema = z
  .object({
    ...tenantScopeSchema.shape,
    ...levelFields,
  })
  .refine(agesInOrder, agesIssue);

/** New order of every level of an institution, first to last. */
export const reorderLevelsRequestSchema = z.object({
  institution_id: uuidV7Schema,
  ids: z.array(uuidV7Schema).min(1).max(100),
});

export const reorderLevelsWithTenantRequestSchema = reorderLevelsRequestSchema.extend(tenantScopeSchema.shape);

const duplicateCodes = {
  message: "Each code may be used once.",
  path: ["code"],
};

/**
 * Creates a set of levels in one go (from the education-system suggestions the admin edited).
 * Only allowed while the institution has no levels.
 */
export const levelTemplateRequestSchema = z.object({
  institution_id: uuidV7Schema,
  levels: z.array(levelDraftSchema).min(1).max(60).refine(uniqueCodes, duplicateCodes),
});

export const levelTemplateWithTenantRequestSchema = levelTemplateRequestSchema.extend(tenantScopeSchema.shape);

/** Creates suggested programmes (for example Ghana SHS electives); existing codes are skipped. */
export const programmeTemplateRequestSchema = z.object({
  institution_id: uuidV7Schema,
  programmes: z.array(programmeDraftSchema).min(1).max(40).refine(uniqueCodes, duplicateCodes),
});

export const programmeTemplateWithTenantRequestSchema = programmeTemplateRequestSchema.extend(tenantScopeSchema.shape);

// ── Programmes ──────────────────────────────────────────────────────────────────────────────────

export const programmeSchema = z.object({
  id: uuidV7Schema,
  institution_id: uuidV7Schema,
  code: z.string().min(1),
  name: z.string().min(1),
  description: z.string().nullable(),
  award: z.string().nullable(),
  duration_periods: z.number().int().nullable(),
  credits_required: z.number().nullable(),
  status: catalogStatusSchema,
});

export type Programme = z.infer<typeof programmeSchema>;

export const programmeListResponseSchema = apiEnvelopeSchema(z.array(programmeSchema));
export const programmeResponseSchema = apiEnvelopeSchema(programmeSchema);

const programmeFields = {
  code: catalogCodeSchema,
  name: z.string().trim().min(2).max(160),
  description: optionalTextSchema(1000),
  award: optionalTextSchema(80),
  duration_periods: z.number().int().min(1).max(60).nullish().transform(value => value ?? null),
  credits_required: z.number().min(0).max(9999).nullish().transform(value => value ?? null),
  status: catalogStatusSchema.default("active"),
};

export const programmeInputSchema = z.object(programmeFields);
export type ProgrammeInput = z.infer<typeof programmeInputSchema>;

export const createProgrammeRequestSchema = z.object({
  institution_id: uuidV7Schema,
  items: newItemsSchema(programmeInputSchema),
});
export const createProgrammeWithTenantRequestSchema = createProgrammeRequestSchema.extend(tenantScopeSchema.shape);
export const updateProgrammeWithTenantRequestSchema = z.object({
  ...tenantScopeSchema.shape,
  ...programmeFields,
});

// ── Subjects and courses ────────────────────────────────────────────────────────────────────────

export const courseSchema = z.object({
  id: uuidV7Schema,
  institution_id: uuidV7Schema,
  code: z.string().min(1),
  name: z.string().min(1),
  description: z.string().nullable(),
  department: z.string().nullable(),
  credits: z.number().nullable(),
  status: catalogStatusSchema,
});

export type Course = z.infer<typeof courseSchema>;

export const courseListResponseSchema = apiEnvelopeSchema(z.array(courseSchema));
export const courseResponseSchema = apiEnvelopeSchema(courseSchema);

const courseFields = {
  code: catalogCodeSchema,
  name: z.string().trim().min(2).max(160),
  description: optionalTextSchema(1000),
  department: optionalTextSchema(80),
  credits: z.number().min(0).max(999).nullish().transform(value => value ?? null),
  status: catalogStatusSchema.default("active"),
};

export const courseInputSchema = z.object(courseFields);
export type CourseInput = z.infer<typeof courseInputSchema>;

export const createCourseRequestSchema = z.object({
  institution_id: uuidV7Schema,
  items: newItemsSchema(courseInputSchema),
});
export const createCourseWithTenantRequestSchema = createCourseRequestSchema.extend(tenantScopeSchema.shape);
export const updateCourseWithTenantRequestSchema = z.object({
  ...tenantScopeSchema.shape,
  ...courseFields,
});

// ── Classes ─────────────────────────────────────────────────────────────────────────────────────

export const classTeacherSchema = z.object({
  user_id: uuidV7Schema,
  role: classTeacherRoleSchema,
});

export type ClassTeacher = z.infer<typeof classTeacherSchema>;

/** Someone who teaches one subject to a class and enters only its marks. */
export const subjectTeacherSchema = z.object({
  user_id: uuidV7Schema,
  course_id: uuidV7Schema,
});

export type SubjectTeacher = z.infer<typeof subjectTeacherSchema>;

export const classGroupSchema = z.object({
  id: uuidV7Schema,
  institution_id: uuidV7Schema,
  academic_year_id: uuidV7Schema,
  level_id: uuidV7Schema.nullable(),
  programme_id: uuidV7Schema.nullable(),
  campus_id: uuidV7Schema.nullable(),
  code: z.string().min(1),
  name: z.string().min(1),
  capacity: z.number().int().nullable(),
  room: z.string().nullable(),
  status: classStatusSchema,
  /** From its level: decides who may mark which subject (`teachesCourse`). */
  teaching_mode: teachingModeSchema,
  teachers: z.array(classTeacherSchema),
  subject_teachers: z.array(subjectTeacherSchema),
});

export type ClassGroup = z.infer<typeof classGroupSchema>;

export const classGroupListResponseSchema = apiEnvelopeSchema(z.array(classGroupSchema));
export const classGroupResponseSchema = apiEnvelopeSchema(classGroupSchema);

const nullableId = uuidV7Schema.nullish().transform(value => value ?? null);

const classFields = {
  academic_year_id: uuidV7Schema,
  level_id: nullableId,
  programme_id: nullableId,
  campus_id: nullableId,
  code: catalogCodeSchema,
  name: z.string().trim().min(1).max(80),
  capacity: z.number().int().min(1).max(2000).nullish().transform(value => value ?? null),
  room: optionalTextSchema(40),
  status: classStatusSchema.default("active"),
};

export const classGroupInputSchema = z.object(classFields);
export type ClassGroupInput = z.infer<typeof classGroupInputSchema>;

export const createClassGroupRequestSchema = z.object({
  institution_id: uuidV7Schema,
  items: newItemsSchema(classGroupInputSchema).refine(
    items => items.every(item => item.academic_year_id === items[0]!.academic_year_id),
    {
      message: "Add classes to one academic year at a time.",
      path: ["academic_year_id"],
    },
  ),
});
export const createClassGroupWithTenantRequestSchema = createClassGroupRequestSchema.extend(tenantScopeSchema.shape);
/** Creates the classes of one year again in another, without their teachers or learners. */
export const copyClassesRequestSchema = z
  .object({
    institution_id: uuidV7Schema,
    from_year_id: uuidV7Schema,
    to_year_id: uuidV7Schema,
  })
  .refine(value => value.from_year_id !== value.to_year_id, {
    message: "Choose two different years.",
    path: ["to_year_id"],
  });
export const copyClassesWithTenantRequestSchema = z.object({
  ...institutionScopeSchema.shape,
  from_year_id: uuidV7Schema,
  to_year_id: uuidV7Schema,
});
export const updateClassGroupWithTenantRequestSchema = z.object({
  ...tenantScopeSchema.shape,
  ...classFields,
});

function oneLeadAndUniqueTeachers(value: { teachers: ClassTeacher[] }): boolean {
  const ids = new Set(value.teachers.map(teacher => teacher.user_id));
  const leads = value.teachers.filter(teacher => teacher.role === "lead").length;
  return ids.size === value.teachers.length && leads <= 1;
}

const teachersIssue = {
  message: "Add each person once and choose at most one lead teacher.",
  path: ["teachers"],
};

const subjectTeachersInputSchema = z
  .array(subjectTeacherSchema)
  .max(200)
  .default([])
  .transform(items => [
    ...new Map(items.map(item => [`${item.user_id}:${item.course_id}`, item])).values(),
  ]);

/** Replaces the whole teacher list of a class: class teachers and subject teachers. */
export const setClassTeachersRequestSchema = z
  .object({
    teachers: z.array(classTeacherSchema).max(10),
    subject_teachers: subjectTeachersInputSchema,
  })
  .refine(oneLeadAndUniqueTeachers, teachersIssue);

export const setClassTeachersWithTenantRequestSchema = z
  .object({
    ...tenantScopeSchema.shape,
    teachers: z.array(classTeacherSchema).max(10),
    subject_teachers: subjectTeachersInputSchema,
  })
  .refine(oneLeadAndUniqueTeachers, teachersIssue);

/** Optional filter for the class list. */
export const classGroupListQuerySchema = institutionScopeSchema.extend({
  academic_year_id: uuidV7Schema.optional(),
});

// ── Summary ─────────────────────────────────────────────────────────────────────────────────────

export const academicSummarySchema = z.object({
  active_year: z
    .object({
      id: uuidV7Schema,
      name: z.string(),
      current_period: z.string().nullable(),
    })
    .nullable(),
  years: z.number().int().nonnegative(),
  levels: z.number().int().nonnegative(),
  programmes: z.number().int().nonnegative(),
  courses: z.number().int().nonnegative(),
  classes: z.number().int().nonnegative(),
});

export type AcademicSummary = z.infer<typeof academicSummarySchema>;

export const academicSummaryResponseSchema = apiEnvelopeSchema(academicSummarySchema);

export type AcademicSummaryResponse = z.infer<typeof academicSummaryResponseSchema>;

/** Browser query string for the class list. */
export const classGroupListRequestQuerySchema = z.object({
  institution_id: uuidV7Schema,
  academic_year_id: uuidV7Schema.optional(),
});
