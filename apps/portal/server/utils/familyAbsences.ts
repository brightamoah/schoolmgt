import type { RequestEvent } from "nuxt/server";

/** Absence requests of a linked learner. academic-service checks the family link. */
export function familyAbsenceRequest<T>(
  event: RequestEvent,
  session: { user: { id: string }; tenant: { id: string } },
  learnerId: string,
  request: { method: "GET" | "POST" | "DELETE"; path?: string; body?: Record<string, unknown> },
  parse: (input: unknown) => T,
): Promise<T> {
  const scope = { user_id: session.user.id };
  return studentRequest(
    event,
    session.tenant.id,
    {
      method: request.method,
      path: `family/learners/${encodeId(learnerId)}/absences${request.path ?? ""}`,
      ...(request.method === "POST"
        ? {
            body: {
              ...request.body,
              ...scope,
            },
          }
        : { query: scope }),
    },
    parse,
  );
}
