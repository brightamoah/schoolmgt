import type { DeviceChange } from "@athena/contracts";
import type { AppliedChange, DbClient } from "@athena/database";
import { findAppliedChange, insertAppliedChange } from "../queries/academic/appliedChanges";
import { changeErrors } from "./errors";

/**
 * Call this first, in the transaction that carries out a change from a device. False means it was carried
 * out before: save nothing and answer with how the record is now.
 */
export async function claimChange(
  db: DbClient,
  tenantId: string,
  kind: AppliedChange["kind"],
  change: DeviceChange,
): Promise<boolean> {
  const claimed = await insertAppliedChange(db, {
    tenantId,
    changeId: change.id,
    kind,
    userId: change.made_by,
    madeAt: new Date(change.made_at),
  });
  if (claimed) return true;

  const before = await findAppliedChange(db, tenantId, change.id);
  if (before?.kind !== kind || before.userId !== change.made_by) throw changeErrors.idUsed();
  return false;
}
