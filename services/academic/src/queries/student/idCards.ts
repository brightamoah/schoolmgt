import type { AudienceWithTenantQuery } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { learners } from "@athena/database";
import { count } from "drizzle-orm";
import { audienceCondition } from "./audience";

/** How many cards there are, and how many of them have no photo yet. The relational API cannot count. */
export async function countIdCards(db: DbClient, query: AudienceWithTenantQuery) {
  const [row] = await db
    .select({
      total: count(),
      withPhoto: count(learners.photoRef),
    })
    .from(learners)
    .where(audienceCondition(db, learners, query));
  return {
    total: row?.total ?? 0,
    withoutPhoto: (row?.total ?? 0) - (row?.withPhoto ?? 0),
  };
}

export async function listIdCards(
  db: DbClient,
  query: AudienceWithTenantQuery,
  page: { limit: number; offset: number; photosFirst?: boolean },
) {
  return db.query.learners.findMany({
    where: {
      RAW: table => audienceCondition(db, table, query),
    },
    columns: {
      id: true,
      firstName: true,
      middleName: true,
      lastName: true,
      admissionNumber: true,
      dateOfBirth: true,
      residency: true,
      photoRef: true,
    },
    orderBy: {
      ...(page.photosFirst
        ? { photoRef: "asc" as const }
        : {}),
      lastName: "asc",
      firstName: "asc",
      id: "asc",
    },
    limit: page.limit,
    offset: page.offset,
    with: {
      house: {
        columns: { name: true },
      },
      enrolments: {
        where: { status: "active" },
        orderBy: { enrolledOn: "desc" },
        limit: 1,
        with: {
          classGroup: {
            columns: { name: true },
          },
        },
      },
      guardianLinks: {
        orderBy: { isEmergencyContact: "desc", isPrimary: "desc", createdAt: "asc" },
        limit: 1,
        with: {
          guardian: {
            columns: { phone: true },
          },
        },
      },
    },
  });
}
