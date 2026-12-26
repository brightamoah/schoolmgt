import type { LearnerSex, LearnerStatus, Residency } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import type { SQL } from "drizzle-orm";
import { admissionCounters, enrolments, learners } from "@athena/database";
import { and, count, eq, exists, ilike, inArray, notExists, or, sql } from "drizzle-orm";

export type LearnerValues = {
  admissionNumber: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
  preferredName: string | null;
  dateOfBirth: string | null;
  sex: LearnerSex | null;
  admissionDate: string;
  nationality: string | null;
  nationalId: string | null;
  religion: string | null;
  homeLanguage: string | null;
  residency: Residency;
  houseId: string | null;
  previousSchool: string | null;
  examIndexNumber: string | null;
  medicalNotes: string | null;
  specialNeeds: string | null;
};

export type LearnerFilters = {
  search?: string | undefined;
  status?: LearnerStatus | undefined;
  houseId?: string | undefined;
  academicYearId?: string | undefined;
  levelId?: string | undefined;
  classGroupId?: string | undefined;
  notEnrolledInYearId?: string | undefined;
};

/** Escapes `%`, `_` and `\` so typed text is matched literally by ILIKE. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, match => `\\${match}`);
}

/** Search words: "kofi mensah" matches Kofi Owusu Mensah; each word must hit a name or the number. */
export function searchTokens(search: string | undefined): string[] {
  return (search ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 5);
}

/**
 * The list filter as SQL over `table` (the plain table for counting, the relational query's alias
 * for the page). Enrolment filters become EXISTS sub-queries. One builder keeps the page and the
 * total in step; the relational API cannot count.
 */
function listCondition(
  db: DbClient,
  table: typeof learners,
  tenantId: string,
  institutionId: string,
  filters: LearnerFilters,
): SQL {
  const conditions: (SQL | undefined)[] = [
    eq(table.tenantId, tenantId),
    eq(table.institutionId, institutionId),
  ];
  if (filters.status) conditions.push(eq(table.status, filters.status));
  if (filters.houseId) conditions.push(eq(table.houseId, filters.houseId));

  for (const token of searchTokens(filters.search)) {
    const pattern = `%${escapeLike(token)}%`;
    conditions.push(
      or(
        ilike(table.firstName, pattern),
        ilike(table.middleName, pattern),
        ilike(table.lastName, pattern),
        ilike(table.preferredName, pattern),
        ilike(table.admissionNumber, pattern),
      ),
    );
  }

  if (filters.academicYearId || filters.levelId || filters.classGroupId) {
    conditions.push(
      exists(
        db
          .select({ one: sql`1` })
          .from(enrolments)
          .where(
            and(
              eq(enrolments.tenantId, tenantId),
              eq(enrolments.learnerId, table.id),
              eq(enrolments.status, "active"),
              filters.academicYearId
                ? eq(enrolments.academicYearId, filters.academicYearId)
                : undefined,
              filters.levelId
                ? eq(enrolments.educationLevelId, filters.levelId)
                : undefined,
              filters.classGroupId
                ? eq(enrolments.classGroupId, filters.classGroupId)
                : undefined,
            ),
          ),
      ),
    );
  }

  if (filters.notEnrolledInYearId) {
    conditions.push(
      notExists(
        db
          .select({ one: sql`1` })
          .from(enrolments)
          .where(
            and(
              eq(enrolments.tenantId, tenantId),
              eq(enrolments.learnerId, table.id),
              eq(enrolments.status, "active"),
              eq(enrolments.academicYearId, filters.notEnrolledInYearId),
            ),
          ),
      ),
    );
  }

  return and(...conditions) ?? sql`true`;
}

export async function countLearners(db: DbClient, tenantId: string, institutionId: string, filters: LearnerFilters) {
  return db.$count(learners, listCondition(db, learners, tenantId, institutionId, filters));
}

/** One page of learners by surname, with the active enrolments and the primary guardian. */
export async function listLearners(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  filters: LearnerFilters,
  page: { limit: number; offset: number },
) {
  return db.query.learners.findMany({
    where: {
      RAW: table => listCondition(db, table, tenantId, institutionId, filters),
    },
    columns: {
      medicalNotes: false,
      specialNeeds: false,
    },
    orderBy: { lastName: "asc", firstName: "asc", id: "asc" },
    limit: page.limit,
    offset: page.offset,
    with: {
      enrolments: {
        where: { status: "active" },
        orderBy: { enrolledOn: "desc" },
        with: {
          academicYear: {
            columns: { status: true },
          },
          classGroup: {
            columns: { name: true },
          },
          level: {
            columns: { name: true },
          },
        },
      },
      guardianLinks: {
        where: { isPrimary: true },
        limit: 1,
        with: {
          guardian: {
            columns: {
              title: true,
              firstName: true,
              lastName: true,
              phone: true,
            },
          },
        },
      },
    },
  });
}

export type LearnerListRow = Awaited<ReturnType<typeof listLearners>>[number];

/** A learner with guardians and the full enrolment history. */
export async function findLearnerDetail(db: DbClient, tenantId: string, id: string) {
  const row = await db.query.learners.findFirst({
    where: { tenantId, id },
    with: {
      guardianLinks: {
        orderBy: { createdAt: "asc" },
        with: { guardian: true },
      },
      enrolments: {
        orderBy: { enrolledOn: "desc", createdAt: "desc" },
        with: {
          academicYear: {
            columns: { name: true, status: true },
          },
          classGroup: {
            columns: { name: true },
          },
          level: {
            columns: { name: true },
          },
          programme: {
            columns: { name: true },
          },
        },
      },
    },
  });
  return row ?? null;
}

export type LearnerDetailRow = NonNullable<Awaited<ReturnType<typeof findLearnerDetail>>>;

export async function findLearner(db: DbClient, tenantId: string, id: string) {
  const row = await db.query.learners.findFirst({
    where: { tenantId, id },
    columns: {
      id: true,
      institutionId: true,
      admissionNumber: true,
      status: true,
      admissionDate: true,
    },
  });
  return row ?? null;
}

export async function findLearnersByIds(db: DbClient, tenantId: string, ids: string[]) {
  if (ids.length === 0) return [];
  return db.query.learners.findMany({
    where: {
      tenantId,
      id: { in: ids },
    },
    columns: { id: true, institutionId: true, status: true },
  });
}

export async function admissionNumberExists(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  admissionNumber: string,
) {
  const row = await db.query.learners.findFirst({
    where: { tenantId, institutionId, admissionNumber },
    columns: { id: true },
  });
  return Boolean(row);
}

/**
 * Takes the next admission sequence for an institution and year. One upsert increments the
 * counter atomically, so concurrent admissions never receive the same number.
 */
export async function nextAdmissionSequence(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  year: number,
): Promise<number> {
  const [row] = await db
    .insert(admissionCounters)
    .values({
      tenantId,
      institutionId,
      year,
      lastValue: 1,
    })
    .onConflictDoUpdate({
      target: [admissionCounters.tenantId, admissionCounters.institutionId, admissionCounters.year],
      set: { lastValue: sql`${admissionCounters.lastValue} + 1` },
    })
    .returning({ value: admissionCounters.lastValue });
  if (!row) throw new Error("Admission counter upsert returned no row.");
  return row.value;
}

export async function insertLearner(
  db: DbClient,
  values: LearnerValues & { tenantId: string; institutionId: string },
) {
  const [row] = await db.insert(learners).values(values).returning({ id: learners.id });
  if (!row) throw new Error("Learner insert returned no row.");
  return row;
}

export async function updateLearner(db: DbClient, tenantId: string, id: string, values: LearnerValues) {
  const [row] = await db
    .update(learners)
    .set(values)
    .where(and(eq(learners.tenantId, tenantId), eq(learners.id, id)))
    .returning({ id: learners.id });
  return row ?? null;
}

export async function findLearnerPhoto(db: DbClient, tenantId: string, id: string) {
  const row = await db.query.learners.findFirst({
    where: { tenantId, id },
    columns: { photoRef: true },
  });
  return row ?? null;
}

/** Points the learner at a new photo and returns the previous one, or null for an unknown learner. */
export async function replaceLearnerPhoto(db: DbClient, tenantId: string, id: string, photoRef: string | null) {
  const mine = and(eq(learners.tenantId, tenantId), eq(learners.id, id));
  const [previous] = await db.select({ photoRef: learners.photoRef }).from(learners).where(mine).for("update");
  if (!previous) return null;
  await db.update(learners).set({ photoRef }).where(mine);
  return previous;
}

export async function setLearnerStatus(
  db: DbClient,
  tenantId: string,
  id: string,
  values: { status: LearnerStatus; statusReason: string | null; leftOn: string | null },
) {
  const [row] = await db
    .update(learners)
    .set(values)
    .where(and(eq(learners.tenantId, tenantId), eq(learners.id, id)))
    .returning({ id: learners.id });
  return row ?? null;
}

/** Current learners (active or suspended) of an institution. */
export async function countCurrentLearners(db: DbClient, tenantId: string, institutionId: string) {
  return db.$count(
    learners,
    and(
      eq(learners.tenantId, tenantId),
      eq(learners.institutionId, institutionId),
      inArray(learners.status, ["active", "suspended"]),
    ),
  );
}

/** Current learners (active or suspended) per recorded sex, in one aggregate. */
export async function countCurrentLearnersBySex(db: DbClient, tenantId: string, institutionId: string) {
  return db
    .select({
      sex: learners.sex,
      count: count(),
    })
    .from(learners)
    .where(
      and(
        eq(learners.tenantId, tenantId),
        eq(learners.institutionId, institutionId),
        inArray(learners.status, ["active", "suspended"]),
      ),
    )
    .groupBy(learners.sex);
}
