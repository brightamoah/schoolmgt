import type {
  AcademicPeriod,
  AcademicYear,
  ClassGroup,
  Course,
  EducationLevel,
  Programme,
  TeachingMode,
} from "@athena/contracts";
import type {
  AcademicPeriod as AcademicPeriodRow,
  AcademicYear as AcademicYearRow,
  ClassGroup as ClassGroupRow,
  ClassTeacher as ClassTeacherRow,
  Course as CourseRow,
  EducationLevel as EducationLevelRow,
  Programme as ProgrammeRow,
} from "@athena/database";

import { usualTeachingMode } from "@athena/contracts";

/** Postgres `numeric` arrives as a string; the API speaks numbers. */
export function numericToNumber(value: string | null): number | null {
  if (value === null) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed)
    ? parsed
    : null;
}

/** Numbers are written to `numeric` columns as strings to keep their exact decimal value. */
export function numberToNumeric(value: number | null): string | null {
  return value === null
    ? null
    : String(value);
}

type PeriodRowLike = Pick<
  AcademicPeriodRow,
  "id" | "academicYearId" | "kind" | "name" | "sequence" | "startsOn" | "endsOn" | "status"
>;

export function toAcademicPeriod(row: PeriodRowLike): AcademicPeriod {
  return {
    id: row.id,
    academic_year_id: row.academicYearId,
    kind: row.kind,
    name: row.name,
    sequence: row.sequence,
    starts_on: row.startsOn,
    ends_on: row.endsOn,
    status: row.status,
  };
}

export type YearRowWithPeriods = Pick<
  AcademicYearRow,
  "id" | "institutionId" | "name" | "startsOn" | "endsOn" | "status"
> & {
  periods: PeriodRowLike[];
  classCount: number;
};

export function toAcademicYear(row: YearRowWithPeriods): AcademicYear {
  return {
    id: row.id,
    institution_id: row.institutionId,
    name: row.name,
    starts_on: row.startsOn,
    ends_on: row.endsOn,
    status: row.status,
    class_count: Number(row.classCount),
    periods: [...row.periods]
      .sort((a, b) => a.startsOn.localeCompare(b.startsOn) || a.sequence - b.sequence)
      .map(toAcademicPeriod),
  };
}

export function toEducationLevel(row: EducationLevelRow): EducationLevel {
  return {
    id: row.id,
    institution_id: row.institutionId,
    code: row.code,
    name: row.name,
    sequence: row.sequence,
    age_from: row.ageFrom,
    age_to: row.ageTo,
    stage: row.stage,
    teaching_mode: row.teachingMode,
    external_exam: row.externalExam,
    is_active: row.isActive,
  };
}

export function toProgramme(row: ProgrammeRow): Programme {
  return {
    id: row.id,
    institution_id: row.institutionId,
    code: row.code,
    name: row.name,
    description: row.description,
    award: row.award,
    duration_periods: row.durationPeriods,
    credits_required: numericToNumber(row.creditsRequired),
    status: row.status,
  };
}

export function toCourse(row: CourseRow): Course {
  return {
    id: row.id,
    institution_id: row.institutionId,
    code: row.code,
    name: row.name,
    description: row.description,
    department: row.department,
    credits: numericToNumber(row.credits),
    status: row.status,
  };
}

export type ClassRowWithTeachers = ClassGroupRow & {
  teachers: Pick<ClassTeacherRow, "userId" | "role">[];
  subjectTeachers: { userId: string; courseId: string }[];
  level: Pick<EducationLevelRow, "stage" | "teachingMode"> | null;
};

export function teachingModeOf(level: Pick<EducationLevelRow, "stage" | "teachingMode"> | null): TeachingMode {
  return level?.teachingMode ?? usualTeachingMode(level?.stage);
}

const teacherRoleOrder = { lead: 0, co_teacher: 1, assistant: 2 } as const;

export function toClassGroup(row: ClassRowWithTeachers): ClassGroup {
  return {
    id: row.id,
    institution_id: row.institutionId,
    academic_year_id: row.academicYearId,
    level_id: row.levelId,
    programme_id: row.programmeId,
    campus_id: row.campusId,
    code: row.code,
    name: row.name,
    capacity: row.capacity,
    room: row.room,
    status: row.status,
    teaching_mode: teachingModeOf(row.level),
    teachers: [...row.teachers]
      .sort((a, b) => teacherRoleOrder[a.role] - teacherRoleOrder[b.role])
      .map(teacher => ({ user_id: teacher.userId, role: teacher.role })),
    subject_teachers: row.subjectTeachers.map(teacher => ({ user_id: teacher.userId, course_id: teacher.courseId })),
  };
}
