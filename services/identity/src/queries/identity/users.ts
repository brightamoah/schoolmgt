import type { DbClient } from "@athena/database";
import { users } from "@athena/database";
import { and, eq, isNull } from "drizzle-orm";

type CreateUserInput = {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
};

export async function findUserByEmail(db: DbClient, email: string) {
  return db.query.users.findFirst({
    where: { email },
  });
}

export async function findUserById(db: DbClient, userId: string) {
  return db.query.users.findFirst({
    where: { id: userId },
  });
}

/** New self-service accounts start as `invited` until the email address is verified. */
export async function createUser(db: DbClient, input: CreateUserInput) {
  const [user] = await db
    .insert(users)
    .values({
      id: input.id,
      email: input.email,
      name: input.name,
      passwordHash: input.passwordHash,
      status: "invited",
    })
    .returning();

  return user ?? null;
}

/** Records the login and, when the stored hash uses old parameters, replaces it. */
export async function markUserLoggedIn(db: DbClient, userId: string, rehashedPassword?: string) {
  await db
    .update(users)
    .set({
      lastLoginAt: new Date(),
      ...(rehashedPassword
        ? { passwordHash: rehashedPassword }
        : {}),
    })
    .where(eq(users.id, userId));
}

/** Marks the address verified once; later calls keep the original timestamp. */
export async function markEmailVerified(db: DbClient, userId: string) {
  await db
    .update(users)
    .set({
      emailVerifiedAt: new Date(),
    })
    .where(and(eq(users.id, userId), isNull(users.emailVerifiedAt)));
}

/** Only an invited account becomes active; suspended/deactivated users are never revived here. */
export async function activateInvitedUser(db: DbClient, userId: string) {
  await db
    .update(users)
    .set({ status: "active" })
    .where(and(eq(users.id, userId), eq(users.status, "invited")));
}

export async function updatePasswordHash(db: DbClient, userId: string, passwordHash: string) {
  await db.update(users).set({ passwordHash }).where(eq(users.id, userId));
}
