import { INTERNAL_TOKEN_HEADER, isValidInternalToken } from "@athena/platform";
import { createError, defineEventHandler, getRequestHeader } from "h3";
import { useRuntimeConfig } from "nitropack/runtime";

function normalisedPath(path: string): string {
  let decoded = path;
  try {
    decoded = decodeURIComponent(path);
  }
  catch {
    // Keep the raw path; malformed escapes are still checked below.
  }
  return decoded.replace(/\\/g, "/").replace(/\/{2,}/g, "/").toLowerCase();
}

/**
 * Every /internal/** route is service-to-service only. Callers must present the shared internal
 * token; requests from browsers or the public internet are rejected before any handler runs.
 */
export default defineEventHandler((event) => {
  if (!normalisedPath(event.path).startsWith("/internal")) return;

  const expected = useRuntimeConfig(event)["internalServiceToken"];
  const presented = getRequestHeader(event, INTERNAL_TOKEN_HEADER);

  if (!isValidInternalToken(presented, typeof expected === "string"
    ? expected
    : undefined)) {
    throw createError({
      statusCode: 401,
      statusMessage: "INTERNAL_AUTH_REQUIRED",
      message: "This endpoint is only available to Athena services.",
    });
  }
});
