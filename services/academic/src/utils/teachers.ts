import type { SaveTeacherInput, Teacher } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { listCourses } from "../queries/academic/courses";
import {
  deleteTeacher,
  findTeacher,
  insertTeachers,
  listTeachers,
  listTeachingWork,
  listYearClassTeachers,
  replaceTaughtSubjects,
  replaceTeacherClasses,
  replaceTeacherSubjects,
} from "../queries/academic/teachers";
import { academicErrors, assessmentErrors, recordInUse } from "./errors";
import { lockOpenYear } from "./years";

/**
 * Everybody who teaches: the people the school added, and those who already have a class, a subject or a lesson, so
 * a school that never made the list still sees its teachers.
 */
export async function loadTeachers(db: DbClient, tenantId: string, institutionId: string): Promise<Teacher[]> {
  const [added, work] = await Promise.all([
    listTeachers(db, tenantId, institutionId),
    listTeachingWork(db, tenantId, institutionId),
  ]);
  const courses = new Map(added.map(teacher => [
    teacher.userId,
    new Set(teacher.subjects.map(item => item.courseId)),
  ]));
  const chosen = new Set(added.filter(teacher => teacher.subjects.length > 0).map(teacher => teacher.userId));
  const coursesOf = (userId: string) => {
    const known = courses.get(userId) ?? new Set<string>();
    courses.set(userId, known);
    return known;
  };

  for (const row of work.classRows) coursesOf(row.userId);
  for (const row of work.subjectRows) coursesOf(row.userId).add(row.courseId);
  for (const row of work.lessonRows) {
    if (!row.teacherUserId) continue;
    const known = coursesOf(row.teacherUserId);
    // A class teacher has lessons in everything; only for people without a list do lessons say what they teach.
    if (!chosen.has(row.teacherUserId)) known.add(row.courseId);
  }
  return [...courses].map(([userId, courseIds]) => ({
    user_id: userId,
    course_ids: [...courseIds],
  }));
}

export async function saveTeacher(db: DbClient, tenantId: string, userId: string, input: SaveTeacherInput) {
  const { institution_id: institutionId, course_ids: courseIds, year } = input;
  const known = new Set((await listCourses(db, tenantId, institutionId)).map(course => course.id));
  if ([
    ...courseIds,
    ...(year?.subjects ?? []).map(item => item.course_id),
  ].some(id => !known.has(id))) {
    throw assessmentErrors.courseNotFound();
  }

  await insertTeachers(db, tenantId, institutionId, [userId]);
  const teacher = await findTeacher(db, tenantId, institutionId, userId);
  // What somebody teaches this year is something they can teach.
  await replaceTeacherSubjects(db, tenantId, teacher!.id, [
    ...new Set([
      ...courseIds,
      ...(year?.subjects ?? []).map(item => item.course_id),
    ]),
  ]);
  if (!year) return;

  const open = await lockOpenYear(db, tenantId, year.academic_year_id);
  if (open.institutionId !== institutionId) throw academicErrors.yearNotFound();
  const classes = new Map((await listYearClassTeachers(db, tenantId, institutionId, open.id)).map(item => [item.id, item]));
  if ([
    ...year.class_ids,
    ...year.subjects.map(item => item.class_group_id),
  ].some(id => !classes.has(id))) {
    throw academicErrors.classNotFound();
  }

  const current = new Set([
    ...classes.values(),
  ]
    .filter(item => item.teachers.some(person => person.userId === userId))
    .map(item => item.id));
  const wanted = new Set(year.class_ids);
  await replaceTeacherClasses(
    db,
    tenantId,
    userId,
    [...wanted].filter(id => !current.has(id)).map(classGroupId => ({
      classGroupId,
      // A class keeps its lead teacher; the second person helps.
      role: classes.get(classGroupId)!.teachers.some(person => person.role === "lead")
        ? "co_teacher"
        : "lead",
    })),
    [...current].filter(id => !wanted.has(id)),
  );
  await replaceTaughtSubjects(
    db,
    tenantId,
    open.id,
    userId,
    year.subjects.map(item => ({ classGroupId: item.class_group_id, courseId: item.course_id })),
  );
}

export async function removeTeacher(db: DbClient, tenantId: string, institutionId: string, userId: string) {
  const work = await listTeachingWork(db, tenantId, institutionId, userId);
  const uses = [
    ...(work.classRows.length + work.subjectRows.length > 0
      ? ["classes"]
      : []),
    ...(work.lessonRows.length > 0
      ? ["lessons"]
      : []),
  ];
  if (uses.length > 0) throw recordInUse(uses);
  if (!(await deleteTeacher(db, tenantId, institutionId, userId))) throw academicErrors.teacherNotFound();
}
