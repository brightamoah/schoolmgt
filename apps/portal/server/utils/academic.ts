import type { RequestEvent } from "nuxt/server";

type AcademicRequest = {
  method: "GET" | "POST" | "PUT" | "DELETE";
  /** Path below `/internal/v1/academic/`, already URL-encoded. */
  path: string;
  body?: Record<string, unknown>;
  query?: Record<string, string | undefined>;
};

/**
 * Calls academic-service for the signed-in tenant. `tenant_id` always comes from the session,
 * never from the browser: GET/DELETE send it in the query string, writes in the body.
 */
export function academicRequest<T>(
  event: RequestEvent,
  tenantId: string,
  request: AcademicRequest,
  parse: (input: unknown) => T,
): Promise<T> {
  const params = new URLSearchParams();
  const sendsBody = request.method === "POST" || request.method === "PUT";

  if (!sendsBody) params.set("tenant_id", tenantId);
  for (const [key, value] of Object.entries(request.query ?? {})) {
    if (value !== undefined) params.set(key, value);
  }

  const search = params.size > 0
    ? `?${params}`
    : "";

  return callService(
    event,
    "ACADEMIC",
    `/internal/v1/academic/${request.path}${search}`,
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

export function encodeId(id: string): string {
  return encodeURIComponent(id);
}
