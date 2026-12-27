import type { RequestEvent } from "nuxt/server";

type AnnouncementRequest = {
  method: "GET" | "POST" | "PUT" | "DELETE";
  /** Path below `/internal/v1/communication/announcements`, starting with `/` or empty. */
  path: string;
  body?: Record<string, unknown>;
  query?: Record<string, string>;
};

/** Calls the announcements area of academic-service; `tenant_id` always comes from the session. */
export function announcementRequest<T>(
  event: RequestEvent,
  tenantId: string,
  { method, path, body, query }: AnnouncementRequest,
  parse: (input: unknown) => T,
): Promise<T> {
  const sendsBody = method === "POST" || method === "PUT";
  const params = new URLSearchParams(sendsBody
    ? {}
    : { ...query, tenant_id: tenantId });
  return callService(
    event,
    "ACADEMIC",
    `/internal/v1/communication/announcements${path}${params.size > 0
      ? `?${params}`
      : ""}`,
    {
      method,
      ...(sendsBody
        ? {
            body: { ...body, tenant_id: tenantId },
          }
        : {}),
    },
    parse,
  );
}
