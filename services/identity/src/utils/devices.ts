import type { MemberDevice, Permission } from "@athena/contracts";
import type { DeviceRow } from "../queries/identity/devices";
import { coversPermissions, hasPermission } from "@athena/contracts";
import { HTTPError } from "nitro";
import { memberPermissions } from "./access";

function permissionsOf(row: DeviceRow): readonly Permission[] {
  const membership = row.user.memberships[0];
  return membership
    ? memberPermissions(membership)
    : [];
}

export function toMemberDevice(row: DeviceRow): MemberDevice {
  return {
    id: row.id,
    user_id: row.userId,
    user_name: row.user.name,
    user_agent: row.userAgent,
    last_seen_at: row.lastSeenAt.toISOString(),
    health_approved: row.healthApprovedAt !== null,
    sees_health: hasPermission(permissionsOf(row), "learners.manage"),
    state: row.clearedAt === null
      ? "active"
      : row.wipedAt === null
        ? "clearing"
        : "cleared",
  };
}

/** Nobody decides about a device of somebody who may do more than they may. */
export function requireAboveDevice(actor: readonly Permission[], row: DeviceRow): void {
  if (coversPermissions(actor, permissionsOf(row))) return;
  throw new HTTPError({
    status: 403,
    statusText: "FORBIDDEN",
    message: "This person has more access than you.",
  });
}

export function deviceNotFound() {
  return new HTTPError({
    status: 404,
    statusText: "DEVICE_NOT_FOUND",
    message: "This device is no longer in the list.",
  });
}
