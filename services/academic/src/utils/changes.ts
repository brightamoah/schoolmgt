import type { DeviceChange } from "@athena/contracts";
import type { AppliedChange, DbClient } from "@athena/database";
import { findAppliedChange, insertAppliedChange } from "../queries/academic/appliedChanges";
import { changeErrors } from "./errors";

/**
 * For a route that also saves without a device. True when the change was carried out before: answer with how
 * the record is now.
 */
export async function isRepeated(
  db: DbClient,
  tenantId: string,
  kind: AppliedChange["kind"],
  input: { change?: DeviceChange | undefined; actor_user_id: string },
  target: string,
): Promise<boolean> {
  return input.change !== undefined
    && !await claimChange(db, tenantId, kind, input.change, { userId: input.actor_user_id, target });
}

/**
 * Call this first, in the transaction that carries out a change from a device. False means it was carried
 * out before: save nothing and answer with how the record is now. `target` is the record: an ID that comes
 * back for another one is refused, never answered as if it was saved.
 */
export async function claimChange(
  db: DbClient,
  tenantId: string,
  kind: AppliedChange["kind"],
  change: DeviceChange,
  { userId, target }: { userId: string; target: string },
): Promise<boolean> {
  if (change.made_by !== userId) throw changeErrors.madeBySomeoneElse();
  const claimed = await insertAppliedChange(db, {
    tenantId,
    changeId: change.id,
    kind,
    userId,
    target,
    madeAt: new Date(change.made_at),
  });
  if (claimed) return true;

  const before = await findAppliedChange(db, tenantId, change.id);
  if (before?.kind !== kind || before.userId !== userId || (before.target ?? target) !== target) throw changeErrors.idUsed();
  return false;
}
