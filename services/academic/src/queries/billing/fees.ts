import type { FeeLine, LearnerAudience, Residency } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { MAX_AUDIENCE_LEARNERS } from "@athena/contracts";
import { feeLines, feeStructureLevels, feeStructures, invoices } from "@athena/database";
import { and, count, eq, inArray } from "drizzle-orm";

const structureWith = {
  lines: {
    orderBy: { sequence: "asc" },
  },
  levels: {
    columns: { levelId: true },
  },
  period: {
    columns: { name: true },
  },
} as const;

export async function listFeeStructures(db: DbClient, tenantId: string, institutionId: string, academicYearId?: string) {
  return db.query.feeStructures.findMany({
    where: {
      tenantId,
      institutionId,
      ...(academicYearId
        ? { academicYearId }
        : {}),
    },
    with: structureWith,
    orderBy: { dueOn: "desc", name: "asc" },
  });
}

export async function findFeeStructure(db: DbClient, tenantId: string, id: string) {
  const row = await db.query.feeStructures.findFirst({
    where: { tenantId, id },
    with: structureWith,
  });
  return row ?? null;
}

export type FeeStructureRow = NonNullable<Awaited<ReturnType<typeof findFeeStructure>>>;

/** Serialises editing, deleting and issuing one fee structure. The relational API cannot lock rows. */
export async function lockFeeStructure(db: DbClient, tenantId: string, id: string) {
  const [row] = await db
    .select({ id: feeStructures.id })
    .from(feeStructures)
    .where(and(eq(feeStructures.tenantId, tenantId), eq(feeStructures.id, id)))
    .for("update");
  return row ?? null;
}

/** Issued (not cancelled) invoices per fee structure. */
export async function countIssuedByStructure(db: DbClient, tenantId: string, ids: string[]) {
  if (ids.length === 0) return new Map<string, number>();
  const rows = await db
    .select({
      id: invoices.feeStructureId,
      count: count(),
    })
    .from(invoices)
    .where(and(eq(invoices.tenantId, tenantId), inArray(invoices.feeStructureId, ids), eq(invoices.status, "issued")))
    .groupBy(invoices.feeStructureId);
  return new Map(rows.map(row => [row.id!, row.count]));
}

/** Whether any invoice, cancelled or not, was ever issued from the fees. */
export async function hasInvoices(db: DbClient, tenantId: string, feeStructureId: string) {
  const row = await db.query.invoices.findFirst({
    where: { tenantId, feeStructureId },
    columns: { id: true },
  });
  return Boolean(row);
}

export type FeeStructureValues = {
  academicYearId: string;
  academicPeriodId: string | null;
  name: string;
  currency: string;
  dueOn: string;
};

export async function insertFeeStructure(
  db: DbClient,
  values: FeeStructureValues & { tenantId: string; institutionId: string; createdBy: string },
) {
  const [row] = await db.insert(feeStructures).values(values).returning({ id: feeStructures.id });
  return row!;
}

export async function updateFeeStructure(db: DbClient, tenantId: string, id: string, values: FeeStructureValues) {
  await db.update(feeStructures).set(values).where(and(eq(feeStructures.tenantId, tenantId), eq(feeStructures.id, id)));
}

export async function replaceFeeDetails(
  db: DbClient,
  tenantId: string,
  feeStructureId: string,
  levelIds: string[],
  lines: FeeLine[],
) {
  await db
    .delete(feeStructureLevels)
    .where(and(eq(feeStructureLevels.tenantId, tenantId), eq(feeStructureLevels.feeStructureId, feeStructureId)));
  await db.delete(feeLines).where(and(eq(feeLines.tenantId, tenantId), eq(feeLines.feeStructureId, feeStructureId)));
  if (levelIds.length > 0) {
    await db.insert(feeStructureLevels).values(levelIds.map(levelId => ({ tenantId, feeStructureId, levelId })));
  }
  await db.insert(feeLines).values(lines.map((line, sequence) => ({
    tenantId,
    feeStructureId,
    category: line.category,
    description: line.description,
    audience: line.audience,
    amountMinor: line.amount_minor,
    sequence,
  })));
}

export async function deleteFeeStructure(db: DbClient, tenantId: string, id: string) {
  await db.delete(feeStructures).where(and(eq(feeStructures.tenantId, tenantId), eq(feeStructures.id, id)));
}

export type BillableLearner = {
  id: string;
  residency: Residency;
  firstName: string;
  middleName: string | null;
  lastName: string;
  admissionNumber: string;
  enrolments: { classGroup: { name: string } }[];
};

/**
 * Active learners of the school, narrowed to an audience. With a year they must be enrolled in it, and
 * with `levelIds` in one of those levels; levels and classes always mean a current enrolment.
 */
export async function listBillableLearners(
  db: DbClient,
  tenantId: string,
  input: { institutionId: string; academicYearId?: string; levelIds?: string[]; audience?: LearnerAudience },
): Promise<BillableLearner[]> {
  const { audience } = input;
  const levels = input.levelIds ?? [];
  const chosen = audience?.scope === "levels"
    ? audience.ids
    : null;
  const allowed = chosen && levels.length > 0
    ? chosen.filter(id => levels.includes(id))
    : chosen ?? levels;
  if (chosen && allowed.length === 0) return [];
  const classIds = audience?.scope === "classes"
    ? audience.ids
    : null;
  const enrolment = {
    status: "active" as const,
    ...(input.academicYearId
      ? { academicYearId: input.academicYearId }
      : {}),
    ...(allowed.length > 0
      ? {
          educationLevelId: { in: allowed },
        }
      : {}),
    ...(classIds
      ? {
          classGroupId: { in: classIds },
        }
      : {}),
  };
  const needsEnrolment = Boolean(input.academicYearId) || allowed.length > 0 || classIds !== null;
  const rows = await db.query.learners.findMany({
    where: {
      tenantId,
      institutionId: input.institutionId,
      status: "active",
      ...(audience?.scope === "learners"
        ? {
            id: { in: audience.ids },
          }
        : {}),
      ...(audience && audience.residency !== "all"
        ? { residency: audience.residency }
        : {}),
      ...(needsEnrolment
        ? { enrolments: enrolment }
        : {}),
    },
    columns: {
      id: true,
      residency: true,
      firstName: true,
      middleName: true,
      lastName: true,
      admissionNumber: true,
    },
    with: {
      enrolments: {
        where: { status: "active" },
        columns: { id: true },
        with: {
          classGroup: {
            columns: { name: true },
          },
        },
        orderBy: { enrolledOn: "desc" },
        limit: 1,
      },
    },
    orderBy: { lastName: "asc", firstName: "asc", id: "asc" },
    limit: MAX_AUDIENCE_LEARNERS + 1,
  });
  const excluded = new Set(audience?.excluded_ids);
  return rows.filter(row => !excluded.has(row.id));
}
