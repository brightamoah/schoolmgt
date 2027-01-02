import type { GradeBand, GradingPreset, ReportCardDesign } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { assessmentSettings, gradeBands, gradingSchemes, levelGradingSchemes, resultPublications } from "@athena/database";
import { and, eq } from "drizzle-orm";

const bandColumns = {
  sequence: true,
  minScore: true,
  maxScore: true,
  grade: true,
  gradePoint: true,
  remark: true,
  isPass: true,
} as const;

/** Every scheme of an institution (active first, then retired) with its bands highest first. */
export async function listGradingSchemes(db: DbClient, tenantId: string, institutionId: string) {
  return db.query.gradingSchemes.findMany({
    where: { tenantId, institutionId },
    with: {
      bands: {
        columns: bandColumns,
        orderBy: { sequence: "asc" },
      },
    },
    orderBy: { createdAt: "asc" },
  });
}

export async function findGradingScheme(db: DbClient, tenantId: string, id: string) {
  const row = await db.query.gradingSchemes.findFirst({
    where: { tenantId, id },
    with: {
      bands: {
        columns: bandColumns,
        orderBy: { sequence: "asc" },
      },
    },
  });
  return row ?? null;
}

export type SchemeWithBands = NonNullable<Awaited<ReturnType<typeof findGradingScheme>>>;

/** Scheme ids that published results were graded with (those schemes are locked). */
export async function listLockedSchemeIds(db: DbClient, tenantId: string, schemeIds: string[]) {
  if (schemeIds.length === 0) return new Set<string>();
  const rows = await db.query.resultPublications.findMany({
    where: {
      tenantId,
      schemeId: { in: schemeIds },
      status: "published",
    },
    columns: { schemeId: true },
  });
  return new Set(rows.flatMap(row => row.schemeId
    ? [row.schemeId]
    : []));
}

export type NewScheme = {
  tenantId: string;
  institutionId: string;
  name: string;
  preset: GradingPreset;
  createdBy: string;
  version?: number;
  previousId?: string | null;
};

export async function insertGradingScheme(db: DbClient, values: NewScheme) {
  const [row] = await db.insert(gradingSchemes).values(values).returning({ id: gradingSchemes.id });
  return row!;
}

export async function renameGradingScheme(db: DbClient, tenantId: string, id: string, name: string) {
  await db
    .update(gradingSchemes)
    .set({ name })
    .where(and(eq(gradingSchemes.tenantId, tenantId), eq(gradingSchemes.id, id)));
}

export async function retireGradingScheme(db: DbClient, tenantId: string, id: string) {
  await db
    .update(gradingSchemes)
    .set({ status: "retired" })
    .where(and(eq(gradingSchemes.tenantId, tenantId), eq(gradingSchemes.id, id)));
}

/** Replaces a scheme's bands; `bands` are already sorted highest first. */
export async function replaceGradeBands(db: DbClient, tenantId: string, schemeId: string, bands: GradeBand[]) {
  await db.delete(gradeBands).where(and(eq(gradeBands.tenantId, tenantId), eq(gradeBands.schemeId, schemeId)));
  if (bands.length === 0) return;
  await db.insert(gradeBands).values(bands.map((item, index) => ({
    tenantId,
    schemeId,
    sequence: index + 1,
    minScore: item.min_score,
    maxScore: item.max_score,
    grade: item.grade,
    gradePoint: item.grade_point,
    remark: item.remark,
    isPass: item.is_pass,
  })));
}

/** Deletes a scheme nobody graded with; links from settings and levels go with it. */
export async function deleteGradingScheme(db: DbClient, tenantId: string, id: string) {
  const [row] = await db
    .delete(gradingSchemes)
    .where(and(eq(gradingSchemes.tenantId, tenantId), eq(gradingSchemes.id, id)))
    .returning({ id: gradingSchemes.id });
  return row ?? null;
}

/** Whether a draft or published result publication refers to the scheme. */
export async function schemeHasPublications(db: DbClient, tenantId: string, schemeId: string) {
  const count = await db.$count(
    resultPublications,
    and(eq(resultPublications.tenantId, tenantId), eq(resultPublications.schemeId, schemeId)),
  );
  return count > 0;
}

export async function findAssessmentSettings(db: DbClient, tenantId: string, institutionId: string) {
  const row = await db.query.assessmentSettings.findFirst({
    where: { tenantId, institutionId },
  });
  return row ?? null;
}

export async function upsertAssessmentSettings(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  values: { defaultSchemeId?: string | null; showPositions?: boolean; reportDesign?: ReportCardDesign | null },
) {
  const rowValues = {
    ...values,
    ...(values.reportDesign !== undefined
      ? { reportDesign: values.reportDesign as Record<string, unknown> | null }
      : {}),
  };
  await db
    .insert(assessmentSettings)
    .values({ tenantId, institutionId, ...rowValues })
    .onConflictDoUpdate({
      target: [assessmentSettings.tenantId, assessmentSettings.institutionId],
      set: {
        ...rowValues,
        updatedAt: new Date(),
      },
    });
}

export async function listLevelSchemes(db: DbClient, tenantId: string, institutionId: string) {
  return db.query.levelGradingSchemes.findMany({
    where: { tenantId, institutionId },
    columns: { levelId: true, schemeId: true },
  });
}

export async function findLevelScheme(db: DbClient, tenantId: string, levelId: string) {
  const row = await db.query.levelGradingSchemes.findFirst({
    where: { tenantId, levelId },
    columns: { schemeId: true },
  });
  return row ?? null;
}

export async function setLevelScheme(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  levelId: string,
  schemeId: string | null,
) {
  if (!schemeId) {
    await db
      .delete(levelGradingSchemes)
      .where(and(eq(levelGradingSchemes.tenantId, tenantId), eq(levelGradingSchemes.levelId, levelId)));
    return;
  }
  await db
    .insert(levelGradingSchemes)
    .values({
      tenantId,
      institutionId,
      levelId,
      schemeId,
    })
    .onConflictDoUpdate({
      target: [levelGradingSchemes.tenantId, levelGradingSchemes.levelId],
      set: { schemeId },
    });
}

/** Points the school default and every level link from one scheme to its edited copy. */
export async function repointScheme(db: DbClient, tenantId: string, fromId: string, toId: string) {
  await db
    .update(assessmentSettings)
    .set({ defaultSchemeId: toId })
    .where(and(eq(assessmentSettings.tenantId, tenantId), eq(assessmentSettings.defaultSchemeId, fromId)));
  await db
    .update(levelGradingSchemes)
    .set({ schemeId: toId })
    .where(and(eq(levelGradingSchemes.tenantId, tenantId), eq(levelGradingSchemes.schemeId, fromId)));
}

/** Levels of an institution among `levelIds` (to check a level belongs to the school). */
export async function findInstitutionLevel(db: DbClient, tenantId: string, institutionId: string, levelId: string) {
  const row = await db.query.educationLevels.findFirst({
    where: { tenantId, institutionId, id: levelId },
    columns: { id: true },
  });
  return row ?? null;
}
