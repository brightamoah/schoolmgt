import type { RequestEvent } from "nuxt/server";
import { deviceStateResponseSchema, hasPermission } from "@athena/contracts";

/** Health notes only go to a device an administrator approved, and only for people who manage learners. */
export async function mayKeepHealth(
  event: RequestEvent,
  session: Awaited<ReturnType<typeof requireAuthenticatedSession>>,
  deviceId: string | undefined,
): Promise<boolean> {
  if (!deviceId || !hasPermission(session.user.permissions, "learners.manage")) return false;
  const { data } = await identityRequest(
    event,
    session,
    {
      method: "GET",
      path: "account/device",
      query: { device_id: deviceId },
    },
    payload => deviceStateResponseSchema.parse(payload),
  );
  return data.health_approved && !data.cleared;
}
