import type {
  AssignableRole,
  DashboardLayout,
  MembershipRole,
  MembershipStatus,
  SignupRole,
} from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { memberships, users } from "@athena/database";
import { and, count, eq, ilike, inArray, ne, or, sql } from "drizzle-orm";

/** Loads what `memberPermissions` needs to work out a member's effective permissions. */
export const membershipAccess = {
  roleOverride: {
    columns: { systemRole: true, permissions: true },
  },
  roleAssignments: {
    columns: { roleId: true, institutionIds: true },
    with: {
      role: {
        columns: { id: true, name: true, permissions: true },
      },
    },
  },
} as const;

type CreateMembershipInput = {
  id: string;
  tenantId: string;
  userId: string;
  role: SignupRole;
  institutionIds: string[];
};

export async function findActiveMembership(db: DbClient, userId: string, tenantId: string) {
  return db.query.memberships.findFirst({
    where: { userId, tenantId, status: "active" },
    with: membershipAccess,
  });
}

export async function findMembership(db: DbClient, userId: string, tenantId: string) {
  return db.query.memberships.findFirst({
    where: { userId, tenantId },
  });
}

/** Self-service memberships start as `invited` and activate after email verification. */
export async function createInvitedMembership(db: DbClient, input: CreateMembershipInput) {
  await db
    .insert(memberships)
    .values({
      id: input.id,
      tenantId: input.tenantId,
      userId: input.userId,
      role: input.role,
      institutionIds: input.institutionIds,
      status: "invited",
    })
    .onConflictDoNothing({
      target: [memberships.tenantId, memberships.userId],
    });
}

export async function activateMembership(db: DbClient, userId: string, tenantId: string) {
  await db
    .update(memberships)
    .set({ status: "active" })
    .where(
      and(
        eq(memberships.userId, userId),
        eq(memberships.tenantId, tenantId),
        eq(memberships.status, "invited"),
      ),
    );
}

export type MemberFilter = {
  tenantId: string;
  /** Undefined means every role. */
  roles?: readonly MembershipRole[] | undefined;
  status?: MembershipStatus | undefined;
  /** An escaped `ilike` pattern (see `toContainsPattern`). */
  searchPattern?: string | undefined;
};

const memberUserColumns = {
  id: true,
  name: true,
  email: true,
  emailVerifiedAt: true,
  lastLoginAt: true,
} as const;

function membershipWhere(filter: MemberFilter) {
  return {
    tenantId: filter.tenantId,
    ...(filter.roles
      ? {
          role: {
            in: [...filter.roles],
          },
        }
      : {}),
    ...(filter.status
      ? { status: filter.status }
      : {}),
  };
}

/**
 * One page of the tenant's members ordered by name. Reads users through the membership relation
 * filter so the order and paging apply to the user's name.
 */
export async function listMembers(
  db: DbClient,
  filter: MemberFilter,
  page: { limit: number; offset: number },
) {
  return db.query.users.findMany({
    where: {
      memberships: membershipWhere(filter),
      ...(filter.searchPattern
        ? {
            OR: [
              {
                name: { ilike: filter.searchPattern },
              },
              {
                email: { ilike: filter.searchPattern },
              },
            ],
          }
        : {}),
    },
    columns: memberUserColumns,
    with: {
      memberships: {
        where: { tenantId: filter.tenantId },
        with: membershipAccess,
        limit: 1,
      },
    },
    orderBy: { name: "asc", id: "asc" },
    limit: page.limit,
    offset: page.offset,
  });
}

/** Total for `listMembers` with the same filter. */
export async function countMembers(db: DbClient, filter: MemberFilter) {
  const search = filter.searchPattern
    ? inArray(
        memberships.userId,
        db
          .select({ id: users.id })
          .from(users)
          .where(or(ilike(users.name, filter.searchPattern), ilike(users.email, filter.searchPattern))),
      )
    : undefined;

  return db.$count(
    memberships,
    and(
      eq(memberships.tenantId, filter.tenantId),
      filter.roles
        ? inArray(memberships.role, [...filter.roles])
        : undefined,
      filter.status
        ? eq(memberships.status, filter.status)
        : undefined,
      search,
    ),
  );
}

/** Active staff members for pickers, ordered by name. */
export async function listActiveStaff(
  db: DbClient,
  tenantId: string,
  roles: readonly MembershipRole[],
) {
  return db.query.users.findMany({
    where: {
      status: "active",
      memberships: {
        tenantId,
        status: "active",
        role: {
          in: [...roles],
        },
      },
    },
    columns: { id: true, name: true },
    with: {
      memberships: {
        where: { tenantId },
        columns: { role: true, institutionIds: true },
        limit: 1,
      },
    },
    orderBy: { name: "asc", id: "asc" },
    limit: 500,
  });
}

/**
 * Active staff of a school with a birthday on one of these days (`MM-DD`). Tenant administrators belong to
 * every school.
 */
export async function listStaffBirthdays(
  db: DbClient,
  filter: { tenantId: string; institutionId: string; roles: readonly MembershipRole[]; days: string[] },
) {
  return db.query.memberships.findMany({
    where: {
      tenantId: filter.tenantId,
      status: "active",
      role: {
        in: [...filter.roles],
      },
      OR: [
        {
          role: "tenant_admin",
        },
        {
          institutionIds: {
            arrayContains: [filter.institutionId],
          },
        },
      ],
      RAW: table => inArray(sql`to_char(${table.dateOfBirth}, 'MM-DD')`, filter.days),
    },
    columns: { userId: true, dateOfBirth: true },
    with: {
      user: {
        columns: { name: true },
      },
    },
  });
}

/** A member of the tenant with the user fields the people directory shows. */
export async function findMember(db: DbClient, tenantId: string, userId: string) {
  const user = await db.query.users.findFirst({
    where: {
      id: userId,
      memberships: { tenantId },
    },
    columns: memberUserColumns,
    with: {
      memberships: {
        where: { tenantId },
        with: membershipAccess,
        limit: 1,
      },
    },
  });

  return user ?? null;
}

/**
 * Locks the tenant's active tenant-admin memberships for the rest of the transaction and returns
 * them. Concurrent demotions serialize on these rows, so the last admin can never be removed.
 * Uses the query builder because the relational API cannot take row locks.
 */
export async function lockActiveTenantAdmins(db: DbClient, tenantId: string) {
  return db
    .select({ userId: memberships.userId })
    .from(memberships)
    .where(
      and(
        eq(memberships.tenantId, tenantId),
        eq(memberships.role, "tenant_admin"),
        eq(memberships.status, "active"),
      ),
    )
    .for("update");
}

/** Changes the role and/or status of a member that is not pending (`invited`). */
export async function updateMembership(
  db: DbClient,
  input: {
    tenantId: string;
    userId: string;
    role?: AssignableRole | undefined;
    status?: "active" | "disabled" | undefined;
    institutionIds?: string[] | undefined;
    dateOfBirth?: string | null | undefined;
    dashboardLayout?: DashboardLayout | null | undefined;
  },
) {
  const [membership] = await db
    .update(memberships)
    .set({
      ...(input.role
        ? { role: input.role }
        : {}),
      ...(input.status
        ? { status: input.status }
        : {}),
      ...(input.institutionIds
        ? { institutionIds: input.institutionIds }
        : {}),
      ...(input.dateOfBirth === undefined
        ? {}
        : { dateOfBirth: input.dateOfBirth }),
      ...(input.dashboardLayout === undefined
        ? {}
        : { dashboardLayout: input.dashboardLayout }),
    })
    .where(
      and(
        eq(memberships.tenantId, input.tenantId),
        eq(memberships.userId, input.userId),
        ne(memberships.status, "invited"),
      ),
    )
    .returning();

  return membership ?? null;
}

/**
 * Gives an accepted invitation its membership. A new row, or a pending self-signup (`invited`)
 * membership, becomes active with the invited role. An active membership keeps its current role
 * (an admin may have changed it since inviting), and a disabled one is never revived: the call
 * returns null so the caller can reject the invitation.
 */
export async function upsertInvitedMembership(
  db: DbClient,
  input: { id: string; tenantId: string; userId: string; role: MembershipRole; institutionIds: string[] },
) {
  const [inserted] = await db
    .insert(memberships)
    .values({
      id: input.id,
      tenantId: input.tenantId,
      userId: input.userId,
      role: input.role,
      institutionIds: input.institutionIds,
      status: "active",
    })
    .onConflictDoUpdate({
      target: [memberships.tenantId, memberships.userId],
      set: { role: input.role, institutionIds: input.institutionIds, status: "active" },
      setWhere: eq(memberships.status, "invited"),
    })
    .returning({ id: memberships.id });

  if (inserted) return inserted;

  const existing = await db.query.memberships.findFirst({
    where: { tenantId: input.tenantId, userId: input.userId, status: "active" },
    columns: { id: true },
  });

  return existing ?? null;
}

/** Active members of the tenant per role, in one aggregate (dashboard counts). */
export async function countActiveMembersByRole(db: DbClient, tenantId: string) {
  return db
    .select({
      role: memberships.role,
      count: count(),
    })
    .from(memberships)
    .where(and(eq(memberships.tenantId, tenantId), eq(memberships.status, "active")))
    .groupBy(memberships.role);
}

/** Names of members by id, whatever their status: history keeps showing who it was. */
export async function listMemberNames(db: DbClient, tenantId: string, userIds: string[]) {
  if (userIds.length === 0) return [];
  return db.query.users.findMany({
    where: {
      id: { in: userIds },
      memberships: { tenantId },
    },
    columns: { id: true, name: true },
  });
}

/** Whether the account also belongs to another tenant. Needs `setUserContext`. */
export async function hasOtherTenants(db: DbClient, userId: string, tenantId: string): Promise<boolean> {
  const row = await db.query.memberships.findFirst({
    where: {
      userId,
      tenantId: { ne: tenantId },
    },
    columns: { id: true },
  });
  return row !== undefined;
}

/** Whether somebody can already run the school. */
export async function hasActiveTenantAdmin(db: DbClient, tenantId: string): Promise<boolean> {
  const membership = await db.query.memberships.findFirst({
    where: { tenantId, role: "tenant_admin", status: "active" },
    columns: { id: true },
  });

  return Boolean(membership);
}
