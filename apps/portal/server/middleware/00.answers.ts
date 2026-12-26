import { defineMiddleware, HTTPError } from "nitro";
import { isNuxtError } from "nuxt/server";

/**
 * Runs around every API route, so no route can forget either of these:
 * - a successful change is recorded in the audit log;
 * - every change and every error answers with a toast (title and short description), so the wording
 *   comes from one place and always says what the server really did.
 *
 * It comes first, so it also covers errors from the middleware after it.
 */
export default defineMiddleware(async (event, next) => {
  if (!event.url.pathname.startsWith("/api/")) return next();

  let answer: unknown;
  try {
    answer = await next();
  }
  catch (error) {
    if (!HTTPError.isError(error) && !isNuxtError(error)) throw error;

    const { status = 500, statusText, message, data } = error;
    throw new HTTPError({
      status,
      statusText,
      message,
      headers: "headers" in error
        ? error.headers
        : undefined,
      data: {
        ...(typeof data === "object" && data !== null
          ? data
          : {}),
        toast: failureToast(event, status, statusText, failureParams(data)),
      },
      cause: error,
    });
  }

  const pattern = event.context.matchedRoute?.route;
  // An unknown `/api/` address reaches the page renderer, whose pattern is `/**`.
  if (!pattern?.startsWith("/api/") || (event.res.status ?? 200) >= 400) return answer;

  recordInAuditLog(event, pattern, answer);

  if (event.req.method === "GET" || event.req.method === "HEAD") return answer;
  if (typeof answer !== "object" || answer === null || Object.getPrototypeOf(answer) !== Object.prototype) return answer;

  const toast = successToast(
    event,
    pattern,
    answerLabel(answer),
  );

  return toast
    ? { ...answer, toast }
    : answer;
});
