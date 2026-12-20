import type { SignupRole } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { memberships } from "@athena/database";
import { and, eq } from "drizzle-orm";

type CreateMembershipInput = {
  id: string;
  tenantId: string;
  userId: string;
  role: SignupRole;
};

export async function findActiveMembership(db: DbClient, userId: string, tenantId: string) {
  return db.query.memberships.findFirst({
    where: { userId, tenantId, status: "active" },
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
