import type { AppliedChange, DbClient } from "@athena/database";
import { appliedChanges } from "@athena/database";

type NewChange = Pick<AppliedChange, "tenantId" | "changeId" | "kind" | "userId" | "target" | "madeAt">;

/**
 * Stores a change from a device; false when it was stored before. A second request with the same change
 * waits here until the first has committed, or goes ahead when the first was undone.
 */
export async function insertAppliedChange(db: DbClient, values: NewChange): Promise<boolean> {
  const rows = await db
    .insert(appliedChanges)
    .values(values)
    .onConflictDoNothing({
      target: [appliedChanges.tenantId, appliedChanges.changeId],
    })
    .returning({ id: appliedChanges.id });
  return rows.length > 0;
}

export async function findAppliedChange(db: DbClient, tenantId: string, changeId: string) {
  const row = await db.query.appliedChanges.findFirst({
    where: { tenantId, changeId },
    columns: { kind: true, userId: true, target: true },
  });
  return row ?? null;
}
