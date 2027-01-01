import type { AttendanceActor, Institution } from "@athena/contracts";
import type { RequestEvent } from "nuxt/server";
import { hasPermission, localDate } from "@athena/contracts";
import { createError } from "nuxt/server";

type AttendanceRequest = {
  method: "GET" | "PUT";
  /** Path below `/internal/v1/attendance/`, already URL-encoded. */
  path: string;
  body?: Record<string, unknown>;
  query?: Record<string, string | number | boolean | undefined>;
};

/**
 * Calls the attendance area of academic-service (`/internal/v1/attendance/**`; it moves to a
 * dedicated attendance-service later). `tenant_id` always comes from the session.
 */
export function attendanceRequest<T>(
  event: RequestEvent,
  tenantId: string,
  request: AttendanceRequest,
  parse: (input: unknown) => T,
): Promise<T> {
  const params = new URLSearchParams();
  const sendsBody = request.method === "PUT";

  if (!sendsBody) params.set("tenant_id", tenantId);
  for (const [key, value] of Object.entries(request.query ?? {})) {
    if (value !== undefined) params.set(key, String(value));
  }

  const search = params.size > 0
    ? `?${params}`
    : "";

  return callService(
    event,
    "ACADEMIC",
    `/internal/v1/attendance/${request.path}${search}`,
    {
      method: request.method,
      ...(sendsBody
        ? {
            body: { ...request.body, tenant_id: tenantId },
          }
        : {}),
    },
    parse,
  );
}

function forbidden(): never {
  throw createError({
    status: 403,
    statusText: "FORBIDDEN",
    message: "You do not have access to this.",
  });
}

/**
 * The signed-in member and what they may do with registers. Reading: `attendance.view` or
 * `attendance.manage` see every class, `attendance.take` only the classes they teach. Writing
 * (`write: true`) needs `attendance.take` (own classes) or `attendance.manage` (any class, any day).
 */
export async function requireAttendanceActor(event: RequestEvent, options: { write: boolean }) {
  const session = await requireAuthenticatedSession(event);
  const granted = session.user.permissions;
  const canManage = hasPermission(granted, "attendance.manage");
  const canTake = hasPermission(granted, "attendance.take");
  const canView = hasPermission(granted, "attendance.view");

  if (options.write
    ? !canManage && !canTake
    : !canManage && !canTake && !canView) {
    forbidden();
  }

  limitToPermission(event, options.write
    ? ["attendance.manage", "attendance.take"]
    : ["attendance.manage", "attendance.take", "attendance.view"]);

  // Read when the request is sent: by then `requireInstitution` knows the school, where this person may do more or less.
  const manages = () => hasPermission(session.user.permissions, "attendance.manage");
  const actor: AttendanceActor = {
    actor_user_id: session.user.id,
    get actor_scope() {
      return manages() || (!options.write && hasPermission(session.user.permissions, "attendance.view"))
        ? "all"
        : "assigned";
    },
    get actor_can_manage() {
      return manages();
    },
  };

  return { session, actor };
}

/** Today in the school's own time zone. */
export function schoolToday(institution: Institution): string {
  return localDate(institution.timezone);
}
