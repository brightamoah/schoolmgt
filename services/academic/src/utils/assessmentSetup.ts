import type { AssessmentSetup, GradeBand, GradingPreset, GradingScheme, ReportCardDesign } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import type { SchemeWithBands } from "../queries/assessment/grading";
import { bandProblems, DEFAULT_ASSESSMENT_SETTINGS, normalizeReportCardDesign, roundTo, sortBands } from "@athena/contracts";
import {
  deleteComponents,
  insertComponents,
  listComponents,
  listScopeComponents,
  listUsedComponentIds,
  updateComponent,
} from "../queries/assessment/components";
import {
  deleteGradingScheme,
  findAssessmentSettings,
  findGradingScheme,
  findInstitutionLevel,
  insertGradingScheme,
  listGradingSchemes,
  listLevelSchemes,
  listLockedSchemeIds,
  renameGradingScheme,
  replaceGradeBands,
  repointScheme,
  retireGradingScheme,
  schemeHasPublications,
  setLevelScheme,
  upsertAssessmentSettings,
} from "../queries/assessment/grading";
import { academicErrors, assessmentErrors } from "./errors";

export function bandsFromRows(rows: SchemeWithBands["bands"]): GradeBand[] {
  return rows.map(row => ({
    min_score: row.minScore,
    max_score: row.maxScore,
    grade: row.grade,
    grade_point: row.gradePoint,
    remark: row.remark,
    is_pass: row.isPass,
  }));
}

function toScheme(row: SchemeWithBands, locked: boolean): GradingScheme {
  return {
    id: row.id,
    institution_id: row.institutionId,
    name: row.name,
    preset: row.preset,
    status: row.status,
    version: row.version,
    locked,
    bands: bandsFromRows(row.bands),
  };
}

/** Rounds to two decimals, checks the bands and returns them highest first. */
function checkedBands(bands: readonly GradeBand[]): GradeBand[] {
  const rounded = bands.map(item => ({
    ...item,
    min_score: roundTo(item.min_score, 2),
    max_score: roundTo(item.max_score, 2),
    grade: item.grade.trim(),
    grade_point: item.grade_point === null
      ? null
      : roundTo(item.grade_point, 2),
    remark: item.remark?.trim() || null,
  }));
  const problems = bandProblems(rounded);
  if (problems.length > 0) throw assessmentErrors.invalidBands(problems.map(problem => problem.code));
  return sortBands(rounded);
}

/** Everything Settings › Assessment shows for one institution. */
export async function loadAssessmentSetup(db: DbClient, tenantId: string, institutionId: string): Promise<AssessmentSetup> {
  const [settings, schemes, components, levelSchemes] = await Promise.all([
    findAssessmentSettings(db, tenantId, institutionId),
    listGradingSchemes(db, tenantId, institutionId),
    listComponents(db, tenantId, institutionId),
    listLevelSchemes(db, tenantId, institutionId),
  ]);
  const locked = await listLockedSchemeIds(db, tenantId, schemes.map(scheme => scheme.id));

  return {
    institution_id: institutionId,
    default_scheme_id: settings?.defaultSchemeId ?? DEFAULT_ASSESSMENT_SETTINGS.default_scheme_id,
    show_positions: settings?.showPositions ?? DEFAULT_ASSESSMENT_SETTINGS.show_positions,
    report_design: normalizeReportCardDesign(settings?.reportDesign as Partial<ReportCardDesign> | null | undefined),
    schemes: schemes.map(scheme => toScheme(scheme, locked.has(scheme.id))),
    components: components.map(component => ({
      id: component.id,
      level_id: component.levelId,
      name: component.name,
      kind: component.kind,
      weight: component.weight,
      sequence: component.sequence,
    })),
    level_schemes: levelSchemes.map(link => ({ level_id: link.levelId, scheme_id: link.schemeId })),
  };
}

async function requireActiveScheme(db: DbClient, tenantId: string, institutionId: string, schemeId: string) {
  const scheme = await findGradingScheme(db, tenantId, schemeId);
  if (!scheme || scheme.institutionId !== institutionId) throw assessmentErrors.schemeNotFound();
  if (scheme.status === "retired") throw assessmentErrors.schemeRetired();
  return scheme;
}

/** Creates a scheme; the first scheme of a school becomes its default. */
export async function createScheme(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  actorUserId: string,
  input: { name: string; preset: GradingPreset; bands: GradeBand[] },
): Promise<string> {
  const bands = checkedBands(input.bands);
  const created = await insertGradingScheme(db, {
    tenantId,
    institutionId,
    name: input.name,
    preset: input.preset,
    createdBy: actorUserId,
  });
  await replaceGradeBands(db, tenantId, created.id, bands);

  const settings = await findAssessmentSettings(db, tenantId, institutionId);
  if (!settings?.defaultSchemeId) await upsertAssessmentSettings(db, tenantId, institutionId, { defaultSchemeId: created.id });
  return created.id;
}

/**
 * Renames a scheme and replaces its bands. A scheme that published results were graded with is
 * never changed: the edit becomes its next version, which takes over the school and level links.
 */
export async function updateScheme(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  schemeId: string,
  actorUserId: string,
  input: { name: string; bands: GradeBand[] },
): Promise<string> {
  const scheme = await requireActiveScheme(db, tenantId, institutionId, schemeId);
  const bands = checkedBands(input.bands);
  const locked = (await listLockedSchemeIds(db, tenantId, [schemeId])).has(schemeId);

  if (!locked) {
    await renameGradingScheme(db, tenantId, schemeId, input.name);
    await replaceGradeBands(db, tenantId, schemeId, bands);
    return schemeId;
  }

  const copy = await insertGradingScheme(db, {
    tenantId,
    institutionId,
    name: input.name,
    preset: scheme.preset,
    createdBy: actorUserId,
    version: scheme.version + 1,
    previousId: scheme.id,
  });
  await replaceGradeBands(db, tenantId, copy.id, bands);
  await retireGradingScheme(db, tenantId, scheme.id);
  await repointScheme(db, tenantId, scheme.id, copy.id);
  return copy.id;
}

export async function removeScheme(db: DbClient, tenantId: string, institutionId: string, schemeId: string) {
  const scheme = await findGradingScheme(db, tenantId, schemeId);
  if (!scheme || scheme.institutionId !== institutionId) throw assessmentErrors.schemeNotFound();
  if (await schemeHasPublications(db, tenantId, schemeId)) throw assessmentErrors.schemeInUse();
  await deleteGradingScheme(db, tenantId, schemeId);
}

export async function saveSettings(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  input: { default_scheme_id: string | null; show_positions: boolean },
) {
  if (input.default_scheme_id) await requireActiveScheme(db, tenantId, institutionId, input.default_scheme_id);
  await upsertAssessmentSettings(db, tenantId, institutionId, {
    defaultSchemeId: input.default_scheme_id,
    showPositions: input.show_positions,
  });
}

export async function saveReportCardDesign(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  input: ReportCardDesign,
): Promise<ReportCardDesign> {
  const normalized = normalizeReportCardDesign(input);
  await upsertAssessmentSettings(db, tenantId, institutionId, { reportDesign: normalized });
  return normalized;
}

export async function saveLevelScheme(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  input: { level_id: string; scheme_id: string | null },
) {
  if (!await findInstitutionLevel(db, tenantId, institutionId, input.level_id)) throw academicErrors.levelNotFound();
  if (input.scheme_id) await requireActiveScheme(db, tenantId, institutionId, input.scheme_id);
  await setLevelScheme(db, tenantId, institutionId, input.level_id, input.scheme_id);
}

/**
 * Replaces the components of one scope (the school, or one level's override). Components keep
 * their ids so assessments filed under them stay attached; removing one that assessments use is
 * refused.
 */
export async function saveComponents(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  input: { level_id: string | null; components: { id: string | null; name: string; kind: GradingComponentKind; weight: number }[] },
) {
  if (input.level_id && !await findInstitutionLevel(db, tenantId, institutionId, input.level_id)) {
    throw academicErrors.levelNotFound();
  }

  const existing = await listScopeComponents(db, tenantId, institutionId, input.level_id);
  const existingIds = new Set(existing.map(row => row.id));
  if (input.components.some(component => component.id && !existingIds.has(component.id))) {
    throw assessmentErrors.componentNotFound();
  }

  const keptIds = new Set(input.components.flatMap(component => component.id
    ? [component.id]
    : []));
  const removed = existing.filter(row => !keptIds.has(row.id)).map(row => row.id);
  if ((await listUsedComponentIds(db, tenantId, removed)).size > 0) throw assessmentErrors.componentInUse();

  await deleteComponents(db, tenantId, removed);
  const fresh: Parameters<typeof insertComponents>[4] = [];
  for (const [index, component] of input.components.entries()) {
    const values = {
      name: component.name,
      kind: component.kind,
      weight: component.weight,
      sequence: index + 1,
    };
    if (component.id) await updateComponent(db, tenantId, component.id, values);
    else fresh.push(values);
  }
  await insertComponents(db, tenantId, institutionId, input.level_id, fresh);
}

type GradingComponentKind = AssessmentSetup["components"][number]["kind"];
