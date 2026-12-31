import type { DeviceChange, Learner } from "@athena/contracts";
import type { RequestEvent } from "nuxt/server";
import { changeToQuery, savedLearnerResponseSchema } from "@athena/contracts";

type StudentRequest = {
  method: "GET" | "POST" | "PUT" | "DELETE";
  /** Path below `/internal/v1/student/`, already URL-encoded. */
  path: string;
  body?: Record<string, unknown>;
  query?: Record<string, string | number | boolean | undefined>;
};

/**
 * Calls the learner area of academic-service (`/internal/v1/student/**`; it moves to a dedicated
 * student-service later). `tenant_id` always comes from the session: GET/DELETE send it in the
 * query string, writes in the body.
 */
export function studentRequest<T>(
  event: RequestEvent,
  tenantId: string,
  request: StudentRequest,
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
    `/internal/v1/student/${request.path}${search}`,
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
 * Changes something about a learner, for a route that may get a change from a device late and more than once.
 * Answers with the learner; a repeated change is not recorded again.
 */
export async function changeLearner(
  event: RequestEvent,
  session: { tenant: { id: string }; user: { id: string } },
  request: { method: "POST" | "PUT" | "DELETE"; path: string; body?: Record<string, unknown> },
  change: DeviceChange | undefined,
): Promise<{ data: Learner }> {
  assertOwnChange(change, session.user.id);
  const actor = { actor_user_id: session.user.id };
  const { data, repeated } = await studentRequest(
    event,
    session.tenant.id,
    request.method === "DELETE"
      ? {
          ...request,
          query: {
            ...actor,
            ...changeToQuery(change),
          },
        }
      : {
          ...request,
          body: {
            ...request.body,
            ...actor,
          },
        },
    payload => savedLearnerResponseSchema.parse(payload),
  );
  if (repeated) markRepeated(event);
  return { data };
}
