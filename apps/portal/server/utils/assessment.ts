import type { AssessmentActor } from "@athena/contracts";
import type { RequestEvent } from "nuxt/server";
import { hasPermission } from "@athena/contracts";
import { createError } from "nuxt/server";

type AssessmentServiceRequest = {
  method: "GET" | "POST" | "PUT" | "DELETE";
  /** Path below `/internal/v1/assessment/`, already URL-encoded. */
  path: string;
  body?: Record<string, unknown>;
  query?: Record<string, string | number | boolean | undefined>;
};

/**
 * Calls the assessment area of academic-service (`/internal/v1/assessment/**`; it moves to a
 * dedicated assessment-service later). `tenant_id` always comes from the session.
 */
export function assessmentRequest<T>(
  event: RequestEvent,
  tenantId: string,
  request: AssessmentServiceRequest,
  parse: (input: unknown) => T,
): Promise<T> {
  const params = new URLSearchParams();
  const sendsBody = request.method === "POST" || request.method === "PUT";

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
    `/internal/v1/assessment/${request.path}${search}`,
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

/**
 * The signed-in member and what they may do with assessments. Reading: `assessment.view` or
 * `assessment.manage` see every class, `assessment.enter` only the classes they teach. Writing
 * (`write: true`) needs `assessment.enter` (own classes) or `assessment.manage` (any class).
 * Academic-service re-checks class assignments.
 */
export async function requireAssessmentActor(event: RequestEvent, options: { write: boolean }) {
  const session = await requireAuthenticatedSession(event);
  const granted = session.user.permissions;
  const canManage = hasPermission(granted, "assessment.manage");
  const canEnter = hasPermission(granted, "assessment.enter");
  const canView = hasPermission(granted, "assessment.view");

  if (options.write
    ? !canManage && !canEnter
    : !canManage && !canEnter && !canView) {
    throw createError({
      status: 403,
      statusText: "FORBIDDEN",
      message: "You do not have access to this.",
    });
  }

  limitToPermission(event, options.write
    ? ["assessment.manage", "assessment.enter"]
    : ["assessment.manage", "assessment.enter", "assessment.view"]);

  // Read when the request is sent: by then `requireInstitution` knows the school, where this person may do more or less.
  const manages = () => hasPermission(session.user.permissions, "assessment.manage");
  const actor: AssessmentActor = {
    actor_user_id: session.user.id,
    get actor_scope() {
      return manages() || (!options.write && hasPermission(session.user.permissions, "assessment.view"))
        ? "all"
        : "assigned";
    },
    get actor_can_manage() {
      return manages();
    },
  };

  return { session, actor };
}
