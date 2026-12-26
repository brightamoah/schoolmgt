import { INTERNAL_TOKEN_HEADER, isValidInternalToken } from "@athena/platform";
import { defineMiddleware, HTTPError } from "nitro";
import { useRuntimeConfig } from "nitro/runtime-config";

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
export default defineMiddleware((event) => {
  if (!normalisedPath(event.url.pathname).startsWith("/internal")) return;

  const expected = useRuntimeConfig()["internalServiceToken"];
  const presented = event.req.headers.get(INTERNAL_TOKEN_HEADER);

  if (!isValidInternalToken(presented, typeof expected === "string"
    ? expected
    : undefined)) {
    throw new HTTPError({
      status: 401,
      statusText: "INTERNAL_AUTH_REQUIRED",
      message: "This endpoint is only available to Athena services.",
    });
  }
});
