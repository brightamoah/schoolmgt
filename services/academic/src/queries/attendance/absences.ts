import type { AbsenceFilter, AbsenceReason } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { absenceRequests } from "@athena/database";
import { and, eq } from "drizzle-orm";

const withLearner = {
  learner: {
    columns: { firstName: true, lastName: true, admissionNumber: true },
    with: {
      enrolments: {
        where: { status: "active" },
        orderBy: { enrolledOn: "desc" },
        limit: 1,
        columns: { classGroupId: true },
        with: {
          classGroup: {
            columns: { name: true },
            with: {
              teachers: {
                columns: { userId: true },
              },
            },
          },
        },
      },
    },
  },
} as const;

type AbsencePage = {
  institutionId: string;
  status: AbsenceFilter;
  /** Only learners in classes this person teaches. */
  teacherId: string | null;
  limit: number;
  offset: number;
};

/** One page of requests, latest day first, and how many there are. */
export async function pageAbsences(db: DbClient, tenantId: string, page: AbsencePage) {
  const where = {
    tenantId,
    institutionId: page.institutionId,
    // A withdrawn request needs nothing from the school.
    status: page.status === "all"
      ? { ne: "withdrawn" as const }
      : page.status,
    ...(page.teacherId
      ? {
          learner: {
            enrolments: {
              status: "active" as const,
              classGroup: {
                teachers: { userId: page.teacherId },
              },
            },
          },
        }
      : {}),
  };
  const rows = await db.query.absenceRequests.findMany({
    where,
    with: withLearner,
    orderBy: { startsOn: "desc", id: "desc" },
    limit: page.limit,
    offset: page.offset,
  });
  const total = await db.query.absenceRequests.findMany({
    where,
    columns: { id: true },
  });
  return { rows, total: total.length };
}

export async function listLearnerAbsences(db: DbClient, tenantId: string, learnerId: string) {
  return db.query.absenceRequests.findMany({
    where: { tenantId, learnerId },
    with: withLearner,
    orderBy: { startsOn: "desc", id: "desc" },
    limit: 30,
  });
}

export async function findAbsence(db: DbClient, tenantId: string, id: string) {
  const row = await db.query.absenceRequests.findFirst({
    where: { tenantId, id },
    with: withLearner,
  });
  return row ?? null;
}
export type AbsenceRow = NonNullable<Awaited<ReturnType<typeof findAbsence>>>;

/** A request that is waiting or approved and shares a day with these dates. */
export async function findOverlappingAbsence(
  db: DbClient,
  tenantId: string,
  learnerId: string,
  dates: { startsOn: string; endsOn: string },
) {
  const row = await db.query.absenceRequests.findFirst({
    where: {
      tenantId,
      learnerId,
      status: {
        in: ["pending", "approved"],
      },
      startsOn: { lte: dates.endsOn },
      endsOn: { gte: dates.startsOn },
    },
    columns: { id: true },
  });
  return row ?? null;
}

export async function insertAbsence(db: DbClient, values: typeof absenceRequests.$inferInsert): Promise<string> {
  const [row] = await db.insert(absenceRequests).values(values).returning({ id: absenceRequests.id });
  return row!.id;
}

/** Only a waiting request changes: false when someone else was first. */
export async function closeAbsence(
  db: DbClient,
  tenantId: string,
  id: string,
  values: Partial<Pick<typeof absenceRequests.$inferInsert, "status" | "decidedByUserId" | "decidedAt" | "decisionNote">>,
): Promise<boolean> {
  const rows = await db
    .update(absenceRequests)
    .set(values)
    .where(and(
      eq(absenceRequests.tenantId, tenantId),
      eq(absenceRequests.id, id),
      eq(absenceRequests.status, "pending"),
    ))
    .returning({ id: absenceRequests.id });
  return rows.length > 0;
}

/** The reason of the approved absence that covers `date`, per learner. */
export async function approvedAbsencesOn(
  db: DbClient,
  tenantId: string,
  learnerIds: string[],
  date: string,
): Promise<Map<string, AbsenceReason>> {
  if (learnerIds.length === 0) return new Map();
  const rows = await db.query.absenceRequests.findMany({
    where: {
      tenantId,
      learnerId: { in: learnerIds },
      status: "approved",
      startsOn: { lte: date },
      endsOn: { gte: date },
    },
    columns: { learnerId: true, reason: true },
  });
  return new Map(rows.map(row => [row.learnerId, row.reason]));
}

/** Approved absences that share a day with these dates. */
export async function listApprovedAbsences(
  db: DbClient,
  tenantId: string,
  learnerIds: string[],
  range: { from: string; to: string },
) {
  if (learnerIds.length === 0) return [];
  return db.query.absenceRequests.findMany({
    where: {
      tenantId,
      learnerId: { in: learnerIds },
      status: "approved",
      startsOn: { lte: range.to },
      endsOn: { gte: range.from },
    },
    columns: {
      learnerId: true,
      reason: true,
      startsOn: true,
      endsOn: true,
    },
  });
}

/** The guardian record of an account, for its email address. */
export async function findGuardianByUser(db: DbClient, tenantId: string, userId: string) {
  const row = await db.query.guardians.findFirst({
    where: {
      tenantId,
      userId,
      email: { isNotNull: true },
    },
    columns: { email: true, firstName: true, lastName: true },
  });
  return row ?? null;
}

/** The learners' primary contacts. */
export async function listPrimaryGuardians(db: DbClient, tenantId: string, learnerIds: string[]) {
  if (learnerIds.length === 0) return [];
  return db.query.learners.findMany({
    where: {
      tenantId,
      id: { in: learnerIds },
    },
    columns: { firstName: true, lastName: true },
    with: {
      guardianLinks: {
        where: { isPrimary: true },
        columns: { id: true },
        with: {
          guardian: {
            columns: { email: true, firstName: true, lastName: true },
          },
        },
      },
    },
  });
}
