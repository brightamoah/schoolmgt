import type { DbClient } from "@athena/database";
import { classGroups, classTeachers, subjectTeachers, teachers, teacherSubjects } from "@athena/database";
import { and, eq, inArray } from "drizzle-orm";

/** People the school added as teachers, with the subjects they can teach. */
export async function listTeachers(db: DbClient, tenantId: string, institutionId: string) {
  return db.query.teachers.findMany({
    where: { tenantId, institutionId },
    columns: { userId: true },
    with: {
      subjects: {
        columns: { courseId: true },
      },
    },
    orderBy: { createdAt: "asc" },
  });
}

/** What people teach in the years that are still open: classes, subjects and lessons. */
export async function listTeachingWork(db: DbClient, tenantId: string, institutionId: string, userId?: string) {
  const person = userId
    ? { userId }
    : {};
  const inOpenYear = {
    institutionId,
    academicYear: {
      status: { ne: "closed" as const },
    },
  };
  const [classRows, subjectRows, lessonRows] = await Promise.all([
    db.query.classTeachers.findMany({
      where: { tenantId, ...person, classGroup: inOpenYear },
      columns: { userId: true },
    }),
    db.query.subjectTeachers.findMany({
      where: { tenantId, ...person, classGroup: inOpenYear },
      columns: { userId: true, courseId: true },
    }),
    db.query.timetableEntries.findMany({
      where: {
        tenantId,
        teacherUserId: userId ?? { isNotNull: true },
        classGroup: inOpenYear,
      },
      columns: { teacherUserId: true, courseId: true },
    }),
  ]);
  return { classRows, subjectRows, lessonRows };
}

/** Adds people as teachers; those who already are stay as they are. */
export async function insertTeachers(db: DbClient, tenantId: string, institutionId: string, userIds: string[]) {
  const unique = [
    ...new Set(userIds),
  ];
  if (unique.length === 0) return;
  await db
    .insert(teachers)
    .values(unique.map(userId => ({ tenantId, institutionId, userId })))
    .onConflictDoNothing();
}

export async function findTeacher(db: DbClient, tenantId: string, institutionId: string, userId: string) {
  const teacher = await db.query.teachers.findFirst({
    where: { tenantId, institutionId, userId },
    columns: { id: true },
  });
  return teacher ?? null;
}

export async function deleteTeacher(db: DbClient, tenantId: string, institutionId: string, userId: string) {
  const [teacher] = await db
    .delete(teachers)
    .where(and(
      eq(teachers.tenantId, tenantId),
      eq(teachers.institutionId, institutionId),
      eq(teachers.userId, userId),
    ))
    .returning({ id: teachers.id });
  return teacher ?? null;
}

export async function replaceTeacherSubjects(db: DbClient, tenantId: string, teacherId: string, courseIds: string[]) {
  await db
    .delete(teacherSubjects)
    .where(and(eq(teacherSubjects.tenantId, tenantId), eq(teacherSubjects.teacherId, teacherId)));
  if (courseIds.length > 0) {
    await db.insert(teacherSubjects).values(courseIds.map(courseId => ({ tenantId, teacherId, courseId })));
  }
}

/** Every class of a year, with who teaches it. */
export async function listYearClassTeachers(db: DbClient, tenantId: string, institutionId: string, academicYearId: string) {
  return db.query.classGroups.findMany({
    where: { tenantId, institutionId, academicYearId },
    columns: { id: true },
    with: {
      teachers: {
        columns: { userId: true, role: true },
      },
    },
  });
}

function classesOfYear(db: DbClient, tenantId: string, academicYearId: string) {
  return db
    .select({ id: classGroups.id })
    .from(classGroups)
    .where(and(eq(classGroups.tenantId, tenantId), eq(classGroups.academicYearId, academicYearId)));
}

/** Makes these the only classes of the year somebody is class teacher of. Their role in classes they keep stays. */
export async function replaceTeacherClasses(
  db: DbClient,
  tenantId: string,
  userId: string,
  added: { classGroupId: string; role: "lead" | "co_teacher" }[],
  removedClassIds: string[],
) {
  if (removedClassIds.length > 0) {
    await db.delete(classTeachers).where(and(
      eq(classTeachers.tenantId, tenantId),
      eq(classTeachers.userId, userId),
      inArray(classTeachers.classGroupId, removedClassIds),
    ));
  }
  if (added.length > 0) {
    await db.insert(classTeachers).values(added.map(item => ({ tenantId, userId, ...item }))).onConflictDoNothing();
  }
}

/** Replaces the subjects somebody teaches in one year; other teachers of the same classes are not touched. */
export async function replaceTaughtSubjects(
  db: DbClient,
  tenantId: string,
  academicYearId: string,
  userId: string,
  subjects: { classGroupId: string; courseId: string }[],
) {
  await db.delete(subjectTeachers).where(and(
    eq(subjectTeachers.tenantId, tenantId),
    eq(subjectTeachers.userId, userId),
    inArray(subjectTeachers.classGroupId, classesOfYear(db, tenantId, academicYearId)),
  ));
  if (subjects.length > 0) {
    await db.insert(subjectTeachers).values(subjects.map(item => ({ tenantId, userId, ...item })));
  }
}
