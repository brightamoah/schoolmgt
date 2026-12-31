import type { Position, PositionInput } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import type { SchoolScope } from "./schools";
import { createsCycle } from "@athena/contracts";
import { HTTPError } from "nitro";
import * as queries from "../queries/identity/positions";
import { listSchoolIds } from "../queries/identity/schools";
import { requireSchools } from "./schools";

const errors = {
  notFound: () => new HTTPError({
    status: 404,
    statusText: "POSITION_NOT_FOUND",
    message: "The position was not found.",
  }),
  cycle: () => new HTTPError({
    status: 409,
    statusText: "POSITION_CYCLE",
    message: "A position cannot report to itself or to a position below it.",
  }),
  holder: () => new HTTPError({
    status: 422,
    statusText: "HOLDER_NOT_STAFF",
    message: "Only active staff can hold a position.",
  }),
  notEmpty: () => new HTTPError({
    status: 409,
    statusText: "ORGANOGRAM_NOT_EMPTY",
    message: "The organogram already has positions.",
  }),
};

export async function loadPositions(db: DbClient, tenantId: string): Promise<Position[]> {
  const rows = await queries.listPositions(db, tenantId);
  return rows.map(row => ({
    id: row.id,
    institution_id: row.institutionId,
    title: row.title,
    department: row.department,
    parent_id: row.parentId,
    sequence: row.sequence,
    holders: row.holders
      .map(holder => ({ user_id: holder.userId, name: holder.user.name }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  }));
}

async function loadPosition(db: DbClient, tenantId: string, id: string): Promise<Position> {
  const position = (await loadPositions(db, tenantId)).find(item => item.id === id);
  if (!position) throw errors.notFound();
  return position;
}

/** Creates a position, or replaces everything about an existing one. */
/** A position without a school belongs to the whole organisation, so changing it takes every school. */
async function requirePositionSchools(db: DbClient, tenantId: string, scope: SchoolScope, ids: (string | null)[]) {
  if (scope === null) return;
  const all = ids.includes(null)
    ? await listSchoolIds(db, tenantId)
    : [];
  requireSchools(scope, [
    ...all,
    ...ids.filter(id => id !== null),
  ]);
}

export async function savePosition(
  db: DbClient,
  tenantId: string,
  scope: SchoolScope,
  input: PositionInput,
  id?: string,
): Promise<Position> {
  const existing = await queries.lockPositions(db, tenantId);
  const current = existing.find(item => item.id === id);
  if (id && !current) throw errors.notFound();
  await requirePositionSchools(db, tenantId, scope, [
    input.institution_id,
    ...(current
      ? [current.institution_id]
      : []),
  ]);
  if (input.parent_id && !existing.some(item => item.id === input.parent_id)) throw errors.notFound();
  if (id && createsCycle(existing, id, input.parent_id)) throw errors.cycle();
  if (await queries.countActiveStaff(db, tenantId, input.holder_ids) !== input.holder_ids.length) throw errors.holder();

  const values = {
    title: input.title,
    department: input.department,
    institutionId: input.institution_id,
    parentId: input.parent_id,
  };
  let positionId = id;
  if (positionId) {
    await queries.updatePosition(db, tenantId, positionId, {
      ...values,
      ...(current?.parent_id === input.parent_id
        ? {}
        : { sequence: await queries.nextPositionSequence(db, tenantId, input.parent_id) }),
    });
  }
  else {
    const sequence = await queries.nextPositionSequence(db, tenantId, input.parent_id);
    positionId = (await queries.insertPosition(db, { ...values, tenantId, sequence })).id;
  }
  await queries.replacePositionHolders(db, tenantId, positionId, input.holder_ids);
  return loadPosition(db, tenantId, positionId);
}

export async function movePosition(
  db: DbClient,
  tenantId: string,
  scope: SchoolScope,
  id: string,
  parentId: string | null,
): Promise<Position> {
  const existing = await queries.lockPositions(db, tenantId);
  const current = existing.find(item => item.id === id);
  if (!current) throw errors.notFound();
  await requirePositionSchools(db, tenantId, scope, [current.institution_id]);
  if (parentId && !existing.some(item => item.id === parentId)) throw errors.notFound();
  if (createsCycle(existing, id, parentId)) throw errors.cycle();
  await queries.updatePosition(db, tenantId, id, {
    parentId,
    sequence: await queries.nextPositionSequence(db, tenantId, parentId),
  });
  return loadPosition(db, tenantId, id);
}

export async function removePosition(db: DbClient, tenantId: string, scope: SchoolScope, id: string): Promise<void> {
  const current = (await queries.lockPositions(db, tenantId)).find(item => item.id === id);
  if (!current) throw errors.notFound();
  await requirePositionSchools(db, tenantId, scope, [current.institution_id]);
  await queries.deletePosition(db, tenantId, id, current.parent_id);
}

/** Fills an empty organogram. */
export async function createStarterPositions(
  db: DbClient,
  tenantId: string,
  scope: SchoolScope,
  items: { title: string; parent: number | null }[],
): Promise<Position[]> {
  await requirePositionSchools(db, tenantId, scope, [null]);
  if ((await queries.lockPositions(db, tenantId)).length > 0) throw errors.notEmpty();
  const ids: string[] = [];
  for (const [index, item] of items.entries()) {
    const row = await queries.insertPosition(db, {
      tenantId,
      title: item.title,
      department: null,
      institutionId: null,
      parentId: item.parent === null
        ? null
        : ids[item.parent]!,
      sequence: index + 1,
    });
    ids.push(row.id);
  }
  return loadPositions(db, tenantId);
}
