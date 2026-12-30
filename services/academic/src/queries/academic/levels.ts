import type { EducationStage, TeachingMode } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { classGroups, educationLevels } from "@athena/database";
import { and, eq } from "drizzle-orm";

export type LevelValues = {
  code: string;
  name: string;
  ageFrom: number | null;
  ageTo: number | null;
  stage: EducationStage | null;
  teachingMode?: TeachingMode | null;
  externalExam: string | null;
  isActive: boolean;
};

/** Every level of an institution, first to last. */
export async function listLevels(db: DbClient, tenantId: string, institutionId: string) {
  return db.query.educationLevels.findMany({
    where: { tenantId, institutionId },
    orderBy: { sequence: "asc", name: "asc" },
  });
}

export async function findLevel(db: DbClient, tenantId: string, id: string) {
  const level = await db.query.educationLevels.findFirst({
    where: { tenantId, id },
  });
  return level ?? null;
}

export async function countLevels(db: DbClient, tenantId: string, institutionId: string) {
  return db.$count(
    educationLevels,
    and(eq(educationLevels.tenantId, tenantId), eq(educationLevels.institutionId, institutionId)),
  );
}

export async function countActiveLevels(db: DbClient, tenantId: string, institutionId: string) {
  return db.$count(
    educationLevels,
    and(
      eq(educationLevels.tenantId, tenantId),
      eq(educationLevels.institutionId, institutionId),
      eq(educationLevels.isActive, true),
    ),
  );
}

export async function nextLevelSequence(db: DbClient, tenantId: string, institutionId: string) {
  const last = await db.query.educationLevels.findFirst({
    where: { tenantId, institutionId },
    columns: { sequence: true },
    orderBy: { sequence: "desc" },
  });
  return (last?.sequence ?? 0) + 1;
}

/** Which of these codes are already used. */
export async function takenLevelCodes(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  codes: string[],
) {
  const rows = await db.query.educationLevels.findMany({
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

export async function insertLevels(
  db: DbClient,
  rows: (LevelValues & { tenantId: string; institutionId: string; sequence: number })[],
) {
  if (rows.length === 0) return [];
  return db.insert(educationLevels).values(rows).returning();
}

export async function updateLevel(db: DbClient, tenantId: string, id: string, values: LevelValues) {
  const [level] = await db
    .update(educationLevels)
    .set(values)
    .where(and(eq(educationLevels.tenantId, tenantId), eq(educationLevels.id, id)))
    .returning();
  return level ?? null;
}

export async function setLevelSequence(db: DbClient, tenantId: string, id: string, sequence: number) {
  await db
    .update(educationLevels)
    .set({ sequence })
    .where(and(eq(educationLevels.tenantId, tenantId), eq(educationLevels.id, id)));
}

export async function countLevelClasses(db: DbClient, tenantId: string, levelId: string) {
  return db.$count(classGroups, and(eq(classGroups.tenantId, tenantId), eq(classGroups.levelId, levelId)));
}

export async function deleteLevel(db: DbClient, tenantId: string, id: string) {
  const [level] = await db
    .delete(educationLevels)
    .where(and(eq(educationLevels.tenantId, tenantId), eq(educationLevels.id, id)))
    .returning({ id: educationLevels.id });
  return level ?? null;
}
