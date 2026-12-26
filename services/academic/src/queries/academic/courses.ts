import type { CatalogStatus } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { courses } from "@athena/database";
import { and, eq, ne } from "drizzle-orm";

export type CourseValues = {
  code: string;
  name: string;
  description: string | null;
  department: string | null;
  credits: string | null;
  status: CatalogStatus;
};

export async function listCourses(db: DbClient, tenantId: string, institutionId: string) {
  return db.query.courses.findMany({
    where: { tenantId, institutionId },
    orderBy: { name: "asc" },
  });
}

/** Which of these codes are already used. */
export async function takenCourseCodes(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  codes: string[],
) {
  const rows = await db.query.courses.findMany({
    where: {
      tenantId,
      institutionId,
      code: { in: codes },
    },
    columns: { code: true },
    orderBy: { code: "asc" },
  });
  return rows.map(row => row.code);
}

export async function insertCourses(
  db: DbClient,
  rows: (CourseValues & { tenantId: string; institutionId: string })[],
) {
  return db.insert(courses).values(rows).returning();
}

export async function updateCourse(db: DbClient, tenantId: string, id: string, values: CourseValues) {
  const [course] = await db
    .update(courses)
    .set(values)
    .where(and(eq(courses.tenantId, tenantId), eq(courses.id, id)))
    .returning();
  return course ?? null;
}

export async function countOpenCourses(db: DbClient, tenantId: string, institutionId: string) {
  return db.$count(
    courses,
    and(eq(courses.tenantId, tenantId), eq(courses.institutionId, institutionId), ne(courses.status, "archived")),
  );
}

export async function deleteCourse(db: DbClient, tenantId: string, id: string) {
  const [course] = await db
    .delete(courses)
    .where(and(eq(courses.tenantId, tenantId), eq(courses.id, id)))
    .returning({ id: courses.id });
  return course ?? null;
}
