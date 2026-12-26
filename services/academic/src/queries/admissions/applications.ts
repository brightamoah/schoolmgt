import type { ApplicationListQuery, ApplicationStatus } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { applicationCounters, applicationEvents, applications, applicationTokens } from "@athena/database";
import { and, count, eq, ilike, or, sql } from "drizzle-orm";

const summaryWith = {
  intake: {
    columns: { name: true, academicYearId: true },
  },
  level: {
    columns: { name: true },
  },
} as const;

export async function nextApplicationSequence(db: DbClient, tenantId: string, institutionId: string, year: number) {
  const [row] = await db
    .insert(applicationCounters)
    .values({
      tenantId,
      institutionId,
      year,
      lastValue: 1,
    })
    .onConflictDoUpdate({
      target: [applicationCounters.tenantId, applicationCounters.institutionId, applicationCounters.year],
      set: { lastValue: sql`${applicationCounters.lastValue} + 1` },
    })
    .returning({ lastValue: applicationCounters.lastValue });
  return row!.lastValue;
}

export async function insertApplication(db: DbClient, values: typeof applications.$inferInsert) {
  const [row] = await db.insert(applications).values(values).returning({ id: applications.id });
  return row!.id;
}

export async function insertEvent(db: DbClient, values: typeof applicationEvents.$inferInsert) {
  await db.insert(applicationEvents).values(values);
}

export async function insertToken(db: DbClient, values: typeof applicationTokens.$inferInsert) {
  await db.insert(applicationTokens).values(values);
}

export async function findApplicationIdByToken(db: DbClient, tenantId: string, tokenHash: string) {
  const row = await db.query.applicationTokens.findFirst({
    where: {
      tenantId,
      tokenHash,
      expiresAt: {
        gt: new Date(),
      },
    },
    columns: { applicationId: true },
  });
  return row?.applicationId ?? null;
}

export async function findApplication(db: DbClient, tenantId: string, id: string) {
  const row = await db.query.applications.findFirst({
    where: { tenantId, id },
    with: {
      ...summaryWith,
      events: {
        orderBy: { id: "asc" },
      },
    },
  });
  return row ?? null;
}

export type ApplicationRow = NonNullable<Awaited<ReturnType<typeof findApplication>>>;

/** Serialises decisions on one application. */
export async function lockApplication(db: DbClient, tenantId: string, id: string) {
  const [row] = await db
    .select({ id: applications.id })
    .from(applications)
    .where(and(eq(applications.tenantId, tenantId), eq(applications.id, id)))
    .for("update");
  return row ?? null;
}

export async function updateApplication(
  db: DbClient,
  tenantId: string,
  id: string,
  values: {
    status: ApplicationStatus;
    decisionNote?: string | null;
    offerExpiresOn?: string | null;
    learnerId?: string;
  },
) {
  await db.update(applications).set(values).where(and(eq(applications.tenantId, tenantId), eq(applications.id, id)));
}

function filters(query: ApplicationListQuery, withStatus: boolean) {
  const pattern = query.search
    ? `%${query.search.replace(/[\\%_]/g, character => `\\${character}`)}%`
    : null;
  return and(
    eq(applications.tenantId, query.tenant_id),
    eq(applications.institutionId, query.institution_id),
    query.intake_id
      ? eq(applications.intakeId, query.intake_id)
      : undefined,
    query.level_id
      ? eq(applications.levelId, query.level_id)
      : undefined,
    withStatus && query.status
      ? eq(applications.status, query.status)
      : undefined,
    pattern
      ? or(
          ilike(applications.reference, pattern),
          ilike(applications.guardianPhone, pattern),
          ilike(sql`${applications.firstName} || ' ' || ${applications.lastName}`, pattern),
          ilike(sql`${applications.lastName} || ' ' || ${applications.firstName}`, pattern),
        )
      : undefined,
  );
}

/** One page, plus how many applications have each status. */
export async function pageApplications(db: DbClient, query: ApplicationListQuery) {
  const counts = await db
    .select({
      status: applications.status,
      count: count(),
    })
    .from(applications)
    .where(filters(query, false))
    .groupBy(applications.status);
  const ids = await db
    .select({ id: applications.id })
    .from(applications)
    .where(filters(query, true))
    .orderBy(sql`${applications.id} desc`)
    .limit(query.page_size)
    .offset((query.page - 1) * query.page_size);
  const rows = ids.length === 0
    ? []
    : await db.query.applications.findMany({
        where: {
          tenantId: query.tenant_id,
          id: {
            in: ids.map(row => row.id),
          },
        },
        with: summaryWith,
        orderBy: { id: "desc" },
      });
  return { rows, counts };
}
