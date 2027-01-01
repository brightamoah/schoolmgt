import type { MembershipRole } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { staffRoles } from "@athena/contracts";
import { requests, requestSteps, requestTypes, requestTypeSteps, standIns } from "@athena/database";
import { and, eq } from "drizzle-orm";

// ── Kinds of requests ───────────────────────────────────────────────────────────────────────────

const typeDetails = {
  steps: {
    orderBy: { sequence: "asc" },
    with: {
      role: {
        columns: { name: true },
      },
      user: {
        columns: { name: true },
      },
      position: {
        columns: { title: true },
      },
    },
  },
} as const;

export async function listRequestTypes(db: DbClient, tenantId: string, institutionId: string) {
  return db.query.requestTypes.findMany({
    where: { tenantId, institutionId },
    with: typeDetails,
    orderBy: { name: "asc" },
  });
}
export type RequestTypeRow = Awaited<ReturnType<typeof listRequestTypes>>[number];

export async function findRequestType(db: DbClient, tenantId: string, id: string) {
  const row = await db.query.requestTypes.findFirst({
    where: { tenantId, id },
    with: typeDetails,
  });
  return row ?? null;
}

type TypeValues = Pick<typeof requestTypes.$inferInsert, "name" | "description" | "asksAmount" | "active">;
type StepValues = Omit<typeof requestTypeSteps.$inferInsert, "id" | "tenantId" | "institutionId" | "typeId" | "sequence">;

export async function insertRequestType(db: DbClient, values: TypeValues & { tenantId: string; institutionId: string }) {
  const [row] = await db.insert(requestTypes).values(values).returning({ id: requestTypes.id });
  return row!.id;
}

export async function updateRequestType(db: DbClient, tenantId: string, id: string, values: Partial<TypeValues>) {
  await db.update(requestTypes).set(values).where(and(eq(requestTypes.tenantId, tenantId), eq(requestTypes.id, id)));
}

export async function replaceTypeSteps(
  db: DbClient,
  type: { tenantId: string; institutionId: string; typeId: string },
  steps: StepValues[],
) {
  await db.delete(requestTypeSteps).where(and(
    eq(requestTypeSteps.tenantId, type.tenantId),
    eq(requestTypeSteps.typeId, type.typeId),
  ));
  await db.insert(requestTypeSteps).values(steps.map((step, index) => ({
    ...step,
    ...type,
    sequence: index + 1,
  })));
}

export async function countRequestsOfType(db: DbClient, tenantId: string, typeId: string): Promise<number> {
  return db.$count(requests, and(eq(requests.tenantId, tenantId), eq(requests.typeId, typeId)));
}

export async function deleteRequestType(db: DbClient, tenantId: string, id: string) {
  await db.delete(requestTypes).where(and(eq(requestTypes.tenantId, tenantId), eq(requestTypes.id, id)));
}

// ── Requests ────────────────────────────────────────────────────────────────────────────────────

const requestDetails = {
  requester: {
    columns: { name: true, email: true },
  },
  steps: {
    orderBy: { sequence: "asc" },
  },
} as const;
const MOST_LISTED = 300;

export type RequestFilter = {
  tenantId: string;
  institutionId: string;
  requesterUserId?: string;
  /** Requests whose open step one of these people decides. */
  waitingFor?: string[];
};

/** Newest first. */
export async function listRequests(db: DbClient, filter: RequestFilter) {
  return db.query.requests.findMany({
    where: {
      tenantId: filter.tenantId,
      institutionId: filter.institutionId,
      ...(filter.requesterUserId
        ? { requesterUserId: filter.requesterUserId }
        : {}),
      ...(filter.waitingFor
        ? {
            status: "pending",
            steps: {
              status: "open",
              approverUserIds: { arrayOverlaps: filter.waitingFor },
            },
          }
        : {}),
    },
    with: requestDetails,
    orderBy: { createdAt: "desc", id: "desc" },
    limit: MOST_LISTED,
  });
}
export type RequestRow = Awaited<ReturnType<typeof listRequests>>[number];

export async function findRequest(db: DbClient, tenantId: string, id: string): Promise<RequestRow | null> {
  const row = await db.query.requests.findFirst({
    where: { tenantId, id },
    with: requestDetails,
  });
  return row ?? null;
}

/** Makes two decisions about one request wait for each other. */
export async function lockRequest(db: DbClient, tenantId: string, id: string) {
  await db
    .select({ id: requests.id })
    .from(requests)
    .where(and(eq(requests.tenantId, tenantId), eq(requests.id, id)))
    .for("update");
}

/** False when a request with this ID is there already. */
export async function insertRequest(db: DbClient, values: typeof requests.$inferInsert): Promise<boolean> {
  const rows = await db.insert(requests).values(values).onConflictDoNothing().returning({ id: requests.id });
  return rows.length > 0;
}

export async function insertRequestSteps(db: DbClient, rows: (typeof requestSteps.$inferInsert)[]) {
  await db.insert(requestSteps).values(rows);
}

export async function setRequestStatus(
  db: DbClient,
  tenantId: string,
  id: string,
  status: (typeof requests.$inferSelect)["status"],
) {
  await db.update(requests).set({ status }).where(and(eq(requests.tenantId, tenantId), eq(requests.id, id)));
}

export async function updateRequestStep(
  db: DbClient,
  tenantId: string,
  id: string,
  values: Partial<Pick<typeof requestSteps.$inferInsert, "status" | "decidedByUserId" | "decidedAt" | "comment">>,
) {
  await db.update(requestSteps).set(values).where(and(eq(requestSteps.tenantId, tenantId), eq(requestSteps.id, id)));
}

// ── People ──────────────────────────────────────────────────────────────────────────────────────

/** Active staff of a school, with what decides whether they hold a role there. */
export async function listSchoolStaff(db: DbClient, tenantId: string, institutionId: string) {
  return db.query.memberships.findMany({
    where: {
      tenantId,
      status: "active",
      role: {
        in: [...staffRoles] as MembershipRole[],
      },
      OR: [
        {
          role: "tenant_admin",
        },
        {
          institutionIds: {
            arrayContains: [institutionId],
          },
        },
      ],
      user: { status: "active" },
    },
    columns: { userId: true, role: true },
    with: {
      user: {
        columns: { name: true, email: true },
      },
      roleAssignments: {
        columns: { roleId: true, institutionIds: true },
      },
    },
  });
}
export type SchoolStaff = Awaited<ReturnType<typeof listSchoolStaff>>;

/** The organogram as seen from one school: its own positions and those that serve every school. */
export async function listChart(db: DbClient, tenantId: string, institutionId: string) {
  return db.query.positions.findMany({
    where: {
      tenantId,
      OR: [
        {
          institutionId,
        },
        {
          institutionId: { isNull: true },
        },
      ],
    },
    columns: { id: true, title: true, parentId: true },
    with: {
      holders: {
        columns: { userId: true },
      },
    },
    orderBy: { title: "asc" },
  });
}

// ── Stand-ins ───────────────────────────────────────────────────────────────────────────────────

export async function findStandIn(db: DbClient, tenantId: string, userId: string) {
  const row = await db.query.standIns.findFirst({
    where: { tenantId, userId },
    with: {
      standIn: {
        columns: { name: true },
      },
    },
  });
  return row ?? null;
}

/** The people somebody decides for on this day. */
export async function listStoodInFor(db: DbClient, tenantId: string, standInUserId: string, today: string): Promise<string[]> {
  const rows = await db.query.standIns.findMany({
    where: {
      tenantId,
      standInUserId,
      startsOn: { lte: today },
      endsOn: { gte: today },
    },
    columns: { userId: true },
  });
  return rows.map(row => row.userId);
}

/** Who stands in for these people on this day, so they hear about a request too. */
export async function listStandInsOf(db: DbClient, tenantId: string, userIds: string[], today: string): Promise<string[]> {
  if (userIds.length === 0) return [];
  const rows = await db.query.standIns.findMany({
    where: {
      tenantId,
      userId: { in: userIds },
      startsOn: { lte: today },
      endsOn: { gte: today },
    },
    columns: { standInUserId: true },
  });
  return rows.map(row => row.standInUserId);
}

export async function saveStandIn(
  db: DbClient,
  tenantId: string,
  userId: string,
  value: { standInUserId: string; startsOn: string; endsOn: string } | null,
) {
  if (!value) {
    await db.delete(standIns).where(and(eq(standIns.tenantId, tenantId), eq(standIns.userId, userId)));
    return;
  }
  await db
    .insert(standIns)
    .values({ ...value, tenantId, userId })
    .onConflictDoUpdate({
      target: [standIns.tenantId, standIns.userId],
      set: value,
    });
}
