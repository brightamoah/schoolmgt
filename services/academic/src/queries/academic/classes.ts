import type { ClassStatus, ClassTeacherRole } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import type { ClassRowWithTeachers } from "../../utils/mappers";
import { classGroups, classTeachers, subjectTeachers } from "@athena/database";
import { and, eq } from "drizzle-orm";

export type ClassValues = {
  academicYearId: string;
  levelId: string | null;
  programmeId: string | null;
  campusId: string | null;
  code: string;
  name: string;
  capacity: number | null;
  room: string | null;
  status: ClassStatus;
};

const teacherColumns = {
  columns: { userId: true, role: true },
} as const;

const subjectTeacherColumns = {
  columns: { userId: true, courseId: true },
} as const;

const levelColumns = {
  columns: { sequence: true, stage: true, teachingMode: true },
} as const;

/**
 * Classes of an institution (optionally one year), ordered by level sequence then name. Classes
 * without a level come last. The relational API cannot order by a related column, so the level
 * sequence is loaded and the rows are sorted here.
 */
export async function listClasses(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  academicYearId?: string,
): Promise<ClassRowWithTeachers[]> {
  const rows = await db.query.classGroups.findMany({
    where: academicYearId
      ? { tenantId, institutionId, academicYearId }
      : { tenantId, institutionId },
    with: {
      teachers: teacherColumns,
      subjectTeachers: subjectTeacherColumns,
      level: levelColumns,
    },
    orderBy: { name: "asc" },
  });

  return rows.sort((a, b) => {
    const aSeq = a.level?.sequence ?? Number.MAX_SAFE_INTEGER;
    const bSeq = b.level?.sequence ?? Number.MAX_SAFE_INTEGER;
    return aSeq - bSeq || a.name.localeCompare(b.name, undefined, { numeric: true });
  });
}

export async function findClass(db: DbClient, tenantId: string, id: string): Promise<ClassRowWithTeachers | null> {
  const row = await db.query.classGroups.findFirst({
    where: { tenantId, id },
    with: { teachers: teacherColumns, subjectTeachers: subjectTeacherColumns, level: levelColumns },
  });
  return row ?? null;
}

export async function countActiveClasses(db: DbClient, tenantId: string, institutionId: string) {
  return db.$count(
    classGroups,
    and(
      eq(classGroups.tenantId, tenantId),
      eq(classGroups.institutionId, institutionId),
      eq(classGroups.status, "active"),
    ),
  );
}

/** Which of these codes are already used in the year. */
export async function takenClassCodes(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  academicYearId: string,
  codes: string[],
) {
  const rows = await db.query.classGroups.findMany({
    where: {
      tenantId,
      institutionId,
      academicYearId,
      code: { in: codes },
    },
    columns: { code: true },
    orderBy: { code: "asc" },
  });
  return rows.map(row => row.code);
}

export async function insertClasses(
  db: DbClient,
  rows: (ClassValues & { tenantId: string; institutionId: string })[],
) {
  return db.insert(classGroups).values(rows).returning();
}

export async function updateClass(db: DbClient, tenantId: string, id: string, values: ClassValues) {
  const [row] = await db
    .update(classGroups)
    .set(values)
    .where(and(eq(classGroups.tenantId, tenantId), eq(classGroups.id, id)))
    .returning({ id: classGroups.id });
  return row ?? null;
}

export async function deleteClass(db: DbClient, tenantId: string, id: string) {
  const [row] = await db
    .delete(classGroups)
    .where(and(eq(classGroups.tenantId, tenantId), eq(classGroups.id, id)))
    .returning({ id: classGroups.id });
  return row ?? null;
}

/** Replaces the teacher list of a class. Run inside a transaction. */
export async function replaceClassTeachers(
  db: DbClient,
  tenantId: string,
  classGroupId: string,
  teachers: { userId: string; role: ClassTeacherRole }[],
) {
  await db
    .delete(classTeachers)
    .where(and(eq(classTeachers.tenantId, tenantId), eq(classTeachers.classGroupId, classGroupId)));

  if (teachers.length === 0) return;

  await db
    .insert(classTeachers)
    .values(teachers.map(teacher => ({ tenantId, classGroupId, ...teacher })));
}

/** Replaces the subject teachers of a class. Run inside a transaction. */
export async function replaceSubjectTeachers(
  db: DbClient,
  tenantId: string,
  classGroupId: string,
  teachers: { userId: string; courseId: string }[],
) {
  await db
    .delete(subjectTeachers)
    .where(and(eq(subjectTeachers.tenantId, tenantId), eq(subjectTeachers.classGroupId, classGroupId)));

  if (teachers.length === 0) return;

  await db
    .insert(subjectTeachers)
    .values(teachers.map(teacher => ({ tenantId, classGroupId, ...teacher })));
}
