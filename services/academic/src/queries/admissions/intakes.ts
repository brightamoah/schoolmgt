import type { SaveIntakeRequest } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { seatHoldingStatuses } from "@athena/contracts";
import { applications, intakeLevels, intakes } from "@athena/database";
import { and, count, eq, inArray } from "drizzle-orm";

const intakeWith = {
  levels: {
    with: {
      level: {
        columns: { name: true, sequence: true },
      },
    },
  },
  academicYear: {
    columns: { name: true, status: true },
  },
} as const;

export async function listIntakes(db: DbClient, tenantId: string, institutionId: string) {
  return db.query.intakes.findMany({
    where: { tenantId, institutionId },
    with: intakeWith,
    orderBy: { opensOn: "desc", id: "desc" },
  });
}

/** Open intakes of every school of the tenant; the portal checks the dates in each time zone. */
export async function listOpenIntakes(db: DbClient, tenantId: string) {
  return db.query.intakes.findMany({
    where: { tenantId, status: "open" },
    with: intakeWith,
    orderBy: { closesOn: "asc", id: "asc" },
  });
}

export async function findIntake(db: DbClient, tenantId: string, id: string) {
  const row = await db.query.intakes.findFirst({
    where: { tenantId, id },
    with: intakeWith,
  });
  return row ?? null;
}

export type IntakeRow = NonNullable<Awaited<ReturnType<typeof findIntake>>>;

/** Applications and places taken per intake and level. */
export async function countByIntakeLevel(db: DbClient, tenantId: string, intakeIds: string[]) {
  if (intakeIds.length === 0) return [];
  return db
    .select({
      intakeId: applications.intakeId,
      levelId: applications.levelId,
      status: applications.status,
      count: count(),
    })
    .from(applications)
    .where(and(eq(applications.tenantId, tenantId), inArray(applications.intakeId, intakeIds)))
    .groupBy(applications.intakeId, applications.levelId, applications.status);
}

export async function countSeatsTaken(db: DbClient, tenantId: string, intakeId: string, levelId: string) {
  return db.$count(applications, and(
    eq(applications.tenantId, tenantId),
    eq(applications.intakeId, intakeId),
    eq(applications.levelId, levelId),
    inArray(applications.status, [...seatHoldingStatuses]),
  ));
}

/** Locks the level's places, so two offers cannot both take the last one. */
export async function lockIntakeLevel(db: DbClient, tenantId: string, intakeId: string, levelId: string) {
  const [row] = await db
    .select({ seats: intakeLevels.seats })
    .from(intakeLevels)
    .where(and(
      eq(intakeLevels.tenantId, tenantId),
      eq(intakeLevels.intakeId, intakeId),
      eq(intakeLevels.levelId, levelId),
    ))
    .for("update");
  return row ?? null;
}

function intakeValues(input: SaveIntakeRequest) {
  return {
    academicYearId: input.academic_year_id,
    name: input.name,
    status: input.status,
    opensOn: input.opens_on,
    closesOn: input.closes_on,
    instructions: input.instructions,
  };
}

export async function insertIntake(db: DbClient, tenantId: string, input: SaveIntakeRequest) {
  const [row] = await db
    .insert(intakes)
    .values({
      ...intakeValues(input),
      tenantId,
      institutionId: input.institution_id,
    })
    .returning({ id: intakes.id });
  return row!.id;
}

export async function updateIntake(db: DbClient, tenantId: string, id: string, input: SaveIntakeRequest) {
  await db.update(intakes).set(intakeValues(input)).where(and(eq(intakes.tenantId, tenantId), eq(intakes.id, id)));
}

export async function replaceIntakeLevels(db: DbClient, tenantId: string, intakeId: string, levels: SaveIntakeRequest["levels"]) {
  await db.delete(intakeLevels).where(and(eq(intakeLevels.tenantId, tenantId), eq(intakeLevels.intakeId, intakeId)));
  await db.insert(intakeLevels).values(levels.map(item => ({
    tenantId,
    intakeId,
    levelId: item.level_id,
    seats: item.seats,
  })));
}

export async function deleteIntake(db: DbClient, tenantId: string, id: string) {
  await db.delete(intakes).where(and(eq(intakes.tenantId, tenantId), eq(intakes.id, id)));
}
