import type { NamedItem, TimetableEntry } from "@athena/contracts";
import type { RequestEvent } from "nuxt/server";
import { memberNamesResponseSchema } from "@athena/contracts";

type ScheduleRequest = {
  method: "GET" | "POST" | "PUT" | "DELETE";
  /** Path below `/internal/v1/schedule/`, already URL-encoded. */
  path: string;
  body?: Record<string, unknown>;
  query?: Record<string, string>;
};

/** Calls the schedule area of academic-service; `tenant_id` always comes from the session. */
export function scheduleRequest<T>(
  event: RequestEvent,
  tenantId: string,
  { method, path, body, query }: ScheduleRequest,
  parse: (input: unknown) => T,
): Promise<T> {
  const params = new URLSearchParams(query);
  const sendsBody = method === "POST" || method === "PUT";
  if (!sendsBody) params.set("tenant_id", tenantId);
  const search = params.size > 0
    ? `?${params}`
    : "";
  return callService(
    event,
    "ACADEMIC",
    `/internal/v1/schedule/${path}${search}`,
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

/** Names of tenant members, looked up by id. */
export async function memberNames(event: RequestEvent, tenantId: string, userIds: string[]): Promise<NamedItem[]> {
  if (userIds.length === 0) return [];
  const { data } = await callService(
    event,
    "IDENTITY",
    "/internal/v1/people/names",
    {
      method: "POST",
      body: { tenant_id: tenantId, user_ids: userIds },
    },
    payload => memberNamesResponseSchema.parse(payload),
  );
  return data;
}

/** Adds the teachers' names, which academic-service does not have. */
export async function withTeachers<T extends { entries: TimetableEntry[] }>(
  event: RequestEvent,
  tenantId: string,
  timetable: T,
): Promise<T & { teachers: NamedItem[] }> {
  const ids = new Set(timetable.entries.flatMap(entry => entry.teacher_user_id ?? []));
  return { ...timetable, teachers: await memberNames(event, tenantId, [...ids]) };
}
