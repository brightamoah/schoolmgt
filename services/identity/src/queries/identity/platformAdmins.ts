import type { DbClient } from "@athena/database";

/** Whether the person runs the whole system. Nothing in the app can write this table. */
export async function isPlatformAdmin(db: DbClient, userId: string): Promise<boolean> {
  const row = await db.query.platformAdmins.findFirst({
    where: { userId },
    columns: { id: true },
  });
  return Boolean(row);
}
