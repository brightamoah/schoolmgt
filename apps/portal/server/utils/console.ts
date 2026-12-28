import type { Operator, OperatorRole } from "@athena/contracts";
import type { RequestEvent } from "nuxt/server";
import { operatorResponseSchema } from "@athena/contracts";
import { createError, getCookie, getRequestHeader, getRequestURL, useRuntimeConfig } from "nuxt/server";

const DEV_HOST = "console.localhost";

/** Everything else is refused on the console's address, so no school's data can be asked for there. */
const CONSOLE_API = [
  "/api/platform/",
  "/api/_auth/",
  "/api/_nuxt_icon/",
  "/api/tenant/context",
];

/** The console's own address (`NUXT_CONSOLE_URL`), or `console.localhost` in development. */
export function isConsoleHost(host: string): boolean {
  if (import.meta.dev && host === DEV_HOST) return true;
  return URL.parse(String(useRuntimeConfig().consoleUrl))?.hostname === host;
}

/** For links in emails, from the settings and never from the request. Null while the console has no address. */
export function getConsoleUrl(event: RequestEvent): string | null {
  const configured = URL.parse(String(useRuntimeConfig().consoleUrl));
  if (configured) return configured.origin;
  if (!import.meta.dev) return null;
  const { port } = getRequestURL(event);
  return `http://${DEV_HOST}${port
    ? `:${port}`
    : ""}`;
}

export function requireConsoleUrl(event: RequestEvent): string {
  const url = getConsoleUrl(event);
  if (!url) throw createError({ status: 503, statusText: "SERVICE_UNAVAILABLE", message: "NUXT_CONSOLE_URL is not set." });
  return url;
}

function notFound() {
  return createError({ status: 404, statusText: "NOT_FOUND", message: "This page does not exist." });
}

/**
 * Keeps the owner console and the schools apart: the console's routes exist only on its own address, and
 * nothing else exists there. Runs before the session is read.
 */
export async function guardConsole(event: RequestEvent): Promise<void> {
  const { pathname } = event.url;
  const isApi = pathname.startsWith("/api/");

  if (!event.context.console) {
    if (pathname.startsWith("/api/platform/")) throw notFound();
    return;
  }
  event.res.headers.set("x-robots-tag", "noindex, nofollow");

  const { cloudflareAccessTeam: team, cloudflareAccessAudience: audience } = useRuntimeConfig();
  if (team || audience) {
    const token = getRequestHeader(event, "cf-access-jwt-assertion") ?? getCookie(event, "CF_Authorization");
    if (!await isAccessTokenValid(token, { team, audience })) {
      throw createError({
        status: 403,
        statusText: "CONSOLE_ACCESS_REQUIRED",
        message: "Cloudflare Access did not let this request through.",
      });
    }
  }

  if (!isApi) return;
  if (!CONSOLE_API.some(path => pathname.startsWith(path))) throw notFound();

  // Schools share the domain while it is temporary, so a page there counts as the same site for cookies.
  const { method } = event.req;
  if (method !== "GET" && method !== "HEAD" && getRequestHeader(event, "origin") !== getConsoleUrl(event)) {
    throw createError({ status: 403, statusText: "FORBIDDEN", message: "This request came from another address." });
  }
}

type PortalSession = Awaited<ReturnType<typeof getUserSession>>;

/** Asks identity on every request: somebody whose access was taken away is out at once. */
export async function checkConsoleSession(event: RequestEvent, session: PortalSession): Promise<void> {
  const sessionId = session.secure?.consoleSessionId;
  if (!sessionId || !session.operator) {
    if (session.user || session.operator) await clearUserSession(event);
    return;
  }

  let operator: Operator;
  try {
    ({ data: operator } = await callService(
      event,
      "IDENTITY",
      `/internal/v1/platform/auth/session?session_id=${encodeURIComponent(sessionId)}`,
      { method: "GET" },
      payload => operatorResponseSchema.parse(payload),
    ));
  }
  catch (error) {
    if ((error as { status?: number } | null)?.status !== 401) throw error;
    await clearUserSession(event);
    return;
  }

  event.context.operator = { ...operator, sessionId };
  if (operator.role !== session.operator.role || operator.name !== session.operator.name) {
    await startConsoleSession(event, operator, sessionId);
  }
}

export async function startConsoleSession(event: RequestEvent, operator: Operator, sessionId: string): Promise<void> {
  // The whole cookie is replaced, so nothing from before signing in survives. `UserSession` describes a school's
  // session, whose fields are all missing here.
  const session = {
    operator,
    secure: { consoleSessionId: sessionId },
  };
  await replaceUserSession(event, session as Parameters<typeof replaceUserSession>[1]);
}

export function requireConsole(event: RequestEvent): void {
  if (!event.context.console) throw notFound();
}

/** Requires somebody signed in to the console; identity checks the session and role again. */
export function requireOperator(event: RequestEvent, role?: OperatorRole) {
  const { operator } = event.context;
  requireConsole(event);
  if (!operator) {
    throw createError({
      status: 401,
      statusText: "CONSOLE_SESSION_INVALID",
      message: "Your console session has ended. Sign in again.",
    });
  }
  if (role && operator.role !== role) {
    throw createError({ status: 403, statusText: "FORBIDDEN", message: "Only owners can do this." });
  }
  return operator;
}

type ConsoleRequest = {
  method: "GET" | "POST" | "PUT" | "DELETE";
  /** Path below `/internal/v1/platform/`, already URL-encoded. */
  path: string;
  body?: Record<string, unknown>;
  query?: Record<string, string | number | undefined>;
};

/** Calls identity-service as the signed-in operator. */
export function consoleRequest<T>(
  event: RequestEvent,
  sessionId: string,
  { method, path, body, query }: ConsoleRequest,
  parse: (input: unknown) => T,
): Promise<T> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined) params.set(key, String(value));
  }
  if (method === "GET") params.set("session_id", sessionId);
  const search = params.size > 0
    ? `?${params}`
    : "";
  return callService(
    event,
    "IDENTITY",
    `/internal/v1/platform/${path}${search}`,
    {
      method,
      forwardClient: true,
      ...(method === "GET"
        ? {}
        : {
            body: { ...body, session_id: sessionId },
          }),
    },
    parse,
  );
}
