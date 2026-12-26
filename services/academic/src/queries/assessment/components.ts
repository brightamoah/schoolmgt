import type { ComponentKind } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { assessmentComponents } from "@athena/database";
import { and, eq, inArray } from "drizzle-orm";

/** All components of an institution: the school's own (no level) and every level override. */
export async function listComponents(db: DbClient, tenantId: string, institutionId: string) {
  return db.query.assessmentComponents.findMany({
    where: { tenantId, institutionId },
    orderBy: { sequence: "asc" },
  });
}

/**
 * The components that apply to a level: its own when it has any, otherwise the school's.
 * `levelId` null means the school's.
 */
export async function listComponentsFor(db: DbClient, tenantId: string, institutionId: string, levelId: string | null) {
  if (levelId) {
    const own = await db.query.assessmentComponents.findMany({
      where: { tenantId, institutionId, levelId },
      orderBy: { sequence: "asc" },
    });
    if (own.length > 0) return own;
  }
  return db.query.assessmentComponents.findMany({
    where: {
      tenantId,
      institutionId,
      levelId: { isNull: true },
    },
    orderBy: { sequence: "asc" },
  });
}

/** Components of one scope (school or one level). */
export async function listScopeComponents(db: DbClient, tenantId: string, institutionId: string, levelId: string | null) {
  return db.query.assessmentComponents.findMany({
    where: levelId
      ? { tenantId, institutionId, levelId }
      : {
          tenantId,
          institutionId,
          levelId: { isNull: true },
        },
    columns: { id: true },
  });
}

/** Component ids among `ids` that assessments are filed under. */
export async function listUsedComponentIds(db: DbClient, tenantId: string, ids: string[]) {
  if (ids.length === 0) return new Set<string>();
  const rows = await db.query.assessments.findMany({
    where: {
      tenantId,
      componentId: { in: ids },
    },
    columns: { componentId: true },
  });
  return new Set(rows.map(row => row.componentId));
}

export type ComponentValues = { id: string | null; name: string; kind: ComponentKind; weight: number; sequence: number };

export async function deleteComponents(db: DbClient, tenantId: string, ids: string[]) {
  if (ids.length === 0) return;
  await db
    .delete(assessmentComponents)
    .where(and(eq(assessmentComponents.tenantId, tenantId), inArray(assessmentComponents.id, ids)));
}

export async function updateComponent(db: DbClient, tenantId: string, id: string, values: Omit<ComponentValues, "id">) {
  await db
    .update(assessmentComponents)
    .set(values)
    .where(and(eq(assessmentComponents.tenantId, tenantId), eq(assessmentComponents.id, id)));
}

export async function insertComponents(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  levelId: string | null,
  values: Omit<ComponentValues, "id">[],
) {
  if (values.length === 0) return;
  await db.insert(assessmentComponents).values(values.map(value => ({
    ...value,
    tenantId,
    institutionId,
    levelId,
  })));
}
