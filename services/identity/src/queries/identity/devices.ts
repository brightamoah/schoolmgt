import type { DbClient } from "@athena/database";
import { devices, refusedChanges } from "@athena/database";
import { and, eq, isNull } from "drizzle-orm";
import { membershipAccess } from "./memberships";

type DeviceKey = { tenantId: string; userId: string; deviceId: string };

/** Notes that somebody works on a device, and answers with what is known about it. */
export async function noteDevice(db: DbClient, input: DeviceKey & { sessionId: string; userAgent: string | null }) {
  const seen = {
    sessionId: input.sessionId,
    userAgent: input.userAgent,
    lastSeenAt: new Date(),
  };
  const [row] = await db
    .insert(devices)
    .values({
      ...input,
      ...seen,
    })
    .onConflictDoUpdate({
      target: [devices.tenantId, devices.userId, devices.deviceId],
      set: seen,
    })
    .returning();
  return row!;
}

export async function findOwnDevice(db: DbClient, key: DeviceKey) {
  return db.query.devices.findFirst({ where: key });
}

/** The device removed everything, so whoever works on it next starts anew, without earlier approvals. */
export async function noteWiped(db: DbClient, { tenantId, userId, deviceId }: DeviceKey) {
  await db
    .update(devices)
    .set({
      clearedAt: null,
      clearedBy: null,
      healthApprovedAt: null,
      healthApprovedBy: null,
      wipedAt: new Date(),
    })
    .where(and(eq(devices.tenantId, tenantId), eq(devices.userId, userId), eq(devices.deviceId, deviceId)));
}

/** Of these people, those whose data has to go from this device. */
export async function listClearedUsers(db: DbClient, tenantId: string, deviceId: string, userIds: string[]) {
  return db.query.devices.findMany({
    where: {
      tenantId,
      deviceId,
      userId: { in: userIds },
      clearedAt: { isNotNull: true },
    },
    columns: { userId: true },
  });
}

/** Notes when such a device was told, which is when it removes everything. */
export async function noteTold(db: DbClient, { tenantId, userId, deviceId }: DeviceKey) {
  await db
    .update(devices)
    .set({
      wipedAt: new Date(),
    })
    .where(and(eq(devices.tenantId, tenantId), eq(devices.userId, userId), eq(devices.deviceId, deviceId), isNull(devices.wipedAt)));
}

function withMember(tenantId: string) {
  return ({
    user: {
      columns: { id: true, name: true },
      with: {
        memberships: {
          where: { tenantId },
          with: membershipAccess,
          limit: 1,
        },
      },
    },
  }) as const;
}

/** Devices of the people the caller may see, last used first. Row-level security hides other schools' members. */
export async function listDevices(db: DbClient, tenantId: string, limit: number) {
  return db.query.devices.findMany({
    where: {
      tenantId,
      user: {
        memberships: { tenantId },
      },
    },
    with: withMember(tenantId),
    orderBy: { lastSeenAt: "desc" },
    limit,
  });
}

export async function findDevice(db: DbClient, tenantId: string, id: string) {
  const row = await db.query.devices.findFirst({
    where: {
      tenantId,
      id,
      user: {
        memberships: { tenantId },
      },
    },
    with: withMember(tenantId),
  });
  return row ?? null;
}
export type DeviceRow = NonNullable<Awaited<ReturnType<typeof findDevice>>>;

export async function clearDevice(db: DbClient, tenantId: string, id: string, clearedBy: string) {
  await db
    .update(devices)
    .set({
      clearedAt: new Date(),
      clearedBy,
      healthApprovedAt: null,
      healthApprovedBy: null,
      wipedAt: null,
    })
    .where(and(eq(devices.tenantId, tenantId), eq(devices.id, id)));
}

export async function approveHealth(db: DbClient, tenantId: string, id: string, approvedBy: string | null) {
  await db
    .update(devices)
    .set({
      healthApprovedAt: approvedBy
        ? new Date()
        : null,
      healthApprovedBy: approvedBy,
    })
    .where(and(eq(devices.tenantId, tenantId), eq(devices.id, id)));
}

/** The same change refused again, after it was corrected, replaces what was known about it. */
export async function noteRefused(db: DbClient, values: typeof refusedChanges.$inferInsert) {
  await db
    .insert(refusedChanges)
    .values(values)
    .onConflictDoUpdate({
      target: [refusedChanges.tenantId, refusedChanges.changeId],
      set: {
        code: values.code,
        reason: values.reason,
        settledAt: null,
        outcome: null,
      },
      setWhere: eq(refusedChanges.userId, values.userId),
    });
}

export async function settleRefused(
  db: DbClient,
  input: { tenantId: string; userId: string; changeId: string; outcome: "sent" | "discarded" },
) {
  await db
    .update(refusedChanges)
    .set({
      outcome: input.outcome,
      settledAt: new Date(),
    })
    .where(and(
      eq(refusedChanges.tenantId, input.tenantId),
      eq(refusedChanges.userId, input.userId),
      eq(refusedChanges.changeId, input.changeId),
      isNull(refusedChanges.settledAt),
    ));
}

/** What still waits for somebody first, then the newest. */
export async function listRefused(db: DbClient, tenantId: string, limit: number) {
  return db.query.refusedChanges.findMany({
    where: {
      tenantId,
      user: {
        memberships: { tenantId },
      },
    },
    with: {
      user: {
        columns: { name: true },
      },
    },
    // Descending puts those without a date first.
    orderBy: { settledAt: "desc", createdAt: "desc" },
    limit,
  });
}
