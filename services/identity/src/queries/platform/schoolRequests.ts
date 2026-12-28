import type { SchoolRequestStatus } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { schoolRequests } from "@athena/database";
import { and, eq, gt, isNull, lt } from "drizzle-orm";

// Every query here needs `withConsole`: outside it the table looks empty.

type NewRequest = Omit<typeof schoolRequests.$inferInsert, "id" | "status" | "createdAt">;

export async function createSchoolRequest(db: DbClient, input: NewRequest) {
  await db.insert(schoolRequests).values(input);
}

export async function countRecentSchoolRequests(db: DbClient, adminEmail: string, since: Date) {
  return db.$count(schoolRequests, and(eq(schoolRequests.adminEmail, adminEmail), gt(schoolRequests.createdAt, since)));
}

/** Requests nobody confirmed hold personal details for no reason. */
export async function deleteUnconfirmedSchoolRequests(db: DbClient, before: Date) {
  await db.delete(schoolRequests).where(and(eq(schoolRequests.status, "unconfirmed"), lt(schoolRequests.createdAt, before)));
}

/** Puts the request in front of the console; null when the link is wrong, used or too old. */
export async function confirmSchoolRequest(db: DbClient, tokenHash: string, sentAfter: Date) {
  const [row] = await db
    .update(schoolRequests)
    .set({
      status: "pending",
      confirmedAt: new Date(),
    })
    .where(and(
      eq(schoolRequests.tokenHash, tokenHash),
      eq(schoolRequests.status, "unconfirmed"),
      isNull(schoolRequests.confirmedAt),
      gt(schoolRequests.createdAt, sentAfter),
    ))
    .returning();
  return row ?? null;
}

/** Oldest first while they wait, newest first once decided. */
export async function listSchoolRequests(
  db: DbClient,
  { status, limit, offset }: { status: SchoolRequestStatus; limit: number; offset: number },
) {
  return db.query.schoolRequests.findMany({
    where: { status },
    orderBy: status === "pending"
      ? { createdAt: "asc", id: "asc" }
      : { decidedAt: "desc", id: "desc" },
    limit,
    offset,
  });
}

export async function countSchoolRequests(db: DbClient, status: SchoolRequestStatus) {
  return db.$count(schoolRequests, eq(schoolRequests.status, status));
}

type Decision = {
  status: "approved" | "declined";
  decidedByOperatorId: string;
  decidedByName: string;
  declineReason?: string;
  schoolId?: string;
};

/** Decides a waiting request once; null when it was already decided. */
export async function decideSchoolRequest(db: DbClient, id: string, decision: Decision) {
  const [row] = await db
    .update(schoolRequests)
    .set({
      ...decision,
      decidedAt: new Date(),
    })
    .where(and(eq(schoolRequests.id, id), eq(schoolRequests.status, "pending")))
    .returning();
  return row ?? null;
}
