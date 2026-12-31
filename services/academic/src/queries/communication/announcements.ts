import type { DbClient } from "@athena/database";
import { announcements } from "@athena/database";
import { and, eq, isNull } from "drizzle-orm";

export type AnnouncementValues = Pick<
  typeof announcements.$inferSelect,
  "audience" | "levelId" | "classGroupId" | "title" | "body" | "pinned" | "expiresOn"
>;

const withTarget = {
  level: {
    columns: { name: true },
  },
  classGroup: {
    columns: { name: true },
  },
} as const;

function notEnded(today: string) {
  return {
    OR: [
      {
        expiresOn: { isNull: true as const },
      },
      {
        expiresOn: { gte: today },
      },
    ],
  };
}

/** Newest first, pinned ones on top. */
export async function listAnnouncements(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  options: { today: string; includeEnded: boolean },
) {
  return db.query.announcements.findMany({
    where: {
      tenantId,
      institutionId,
      ...(options.includeEnded
        ? {}
        : notEnded(options.today)),
    },
    with: withTarget,
    orderBy: { pinned: "desc", createdAt: "desc" },
    limit: 100,
  });
}

export type FamilyTargets = { institutionIds: string[]; levelIds: string[]; classGroupIds: string[] };

/** What families of these schools, levels and classes may read. */
export async function listFamilyAnnouncements(db: DbClient, tenantId: string, targets: FamilyTargets, today: string) {
  if (targets.institutionIds.length === 0) return [];
  return db.query.announcements.findMany({
    where: {
      tenantId,
      institutionId: { in: targets.institutionIds },
      audience: {
        in: ["everyone", "families"],
      },
      AND: [
        notEnded(today),
        {
          OR: [
            {
              levelId: { isNull: true },
              classGroupId: { isNull: true },
            },
            ...(targets.levelIds.length > 0
              ? [
                  {
                    levelId: { in: targets.levelIds },
                  },
                ]
              : []),
            ...(targets.classGroupIds.length > 0
              ? [
                  {
                    classGroupId: { in: targets.classGroupIds },
                  },
                ]
              : []),
          ],
        },
      ],
    },
    with: withTarget,
    orderBy: { pinned: "desc", createdAt: "desc" },
    limit: 20,
  });
}

export async function findAnnouncement(db: DbClient, tenantId: string, id: string) {
  const row = await db.query.announcements.findFirst({
    where: { tenantId, id },
    with: withTarget,
  });
  return row ?? null;
}
export type AnnouncementRowWithTarget = NonNullable<Awaited<ReturnType<typeof findAnnouncement>>>;

export async function insertAnnouncement(
  db: DbClient,
  values: AnnouncementValues & { tenantId: string; id?: string; institutionId: string; createdByUserId: string },
): Promise<string> {
  const [row] = await db.insert(announcements).values(values).returning({ id: announcements.id });
  return row!.id;
}

export async function updateAnnouncement(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  id: string,
  values: AnnouncementValues,
): Promise<boolean> {
  const rows = await db
    .update(announcements)
    .set(values)
    .where(and(
      eq(announcements.tenantId, tenantId),
      eq(announcements.institutionId, institutionId),
      eq(announcements.id, id),
    ))
    .returning({ id: announcements.id });
  return rows.length > 0;
}

export async function deleteAnnouncement(db: DbClient, tenantId: string, id: string): Promise<boolean> {
  const rows = await db
    .delete(announcements)
    .where(and(eq(announcements.tenantId, tenantId), eq(announcements.id, id)))
    .returning({ id: announcements.id });
  return rows.length > 0;
}

/** False when it was emailed before, so two clicks never send it twice. */
export async function claimAnnouncementEmail(db: DbClient, tenantId: string, id: string): Promise<boolean> {
  const rows = await db
    .update(announcements)
    .set({
      emailedAt: new Date(),
    })
    .where(and(
      eq(announcements.tenantId, tenantId),
      eq(announcements.id, id),
      isNull(announcements.emailedAt),
    ))
    .returning({ id: announcements.id });
  return rows.length > 0;
}

/** Learners now enrolled in the school, a level or a class, with their guardians' addresses. */
export async function listAudienceGuardians(
  db: DbClient,
  tenantId: string,
  target: { institutionId: string; levelId: string | null; classGroupId: string | null },
) {
  return db.query.enrolments.findMany({
    where: {
      tenantId,
      status: "active",
      ...(target.classGroupId
        ? { classGroupId: target.classGroupId }
        : {}),
      ...(target.levelId
        ? {
            classGroup: { levelId: target.levelId },
          }
        : {}),
      learner: { institutionId: target.institutionId },
    },
    columns: { id: true },
    with: {
      learner: {
        columns: { id: true },
        with: {
          guardianLinks: {
            columns: { id: true },
            with: {
              guardian: {
                columns: { email: true, firstName: true, lastName: true },
              },
            },
          },
        },
      },
    },
  });
}

/** The classes, with their levels, the learners are enrolled in now. */
export async function listCurrentClasses(db: DbClient, tenantId: string, learnerIds: string[]) {
  if (learnerIds.length === 0) return [];
  return db.query.enrolments.findMany({
    where: {
      tenantId,
      status: "active",
      learnerId: { in: learnerIds },
    },
    columns: { classGroupId: true },
    with: {
      classGroup: {
        columns: { levelId: true },
      },
    },
  });
}

/** Undoes the claim when the emails could not be started. */
export async function releaseAnnouncementEmail(db: DbClient, tenantId: string, id: string): Promise<void> {
  await db
    .update(announcements)
    .set({ emailedAt: null })
    .where(and(eq(announcements.tenantId, tenantId), eq(announcements.id, id)));
}
