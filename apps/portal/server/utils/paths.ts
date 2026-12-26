import type { H3Event } from "nitro/h3";
import type { RequestEvent } from "nuxt/server";

/** Paths that never need tenant or session context. */
export function isPublicAssetPath(path: string): boolean {
  return path.startsWith("/_nuxt")
    || path.startsWith("/__nuxt")
    || path.startsWith("/__devtools")
    || path.startsWith("/_ipx")
    || path.startsWith("/api/health")
    || path.startsWith("/api/debug")
    || /\.[a-z0-9]+$/i.test(path);
}

/** Cloudflare bindings for this request, when running on Workers. */
export function getCloudflareEnv(event: RequestEvent): Record<string, unknown> | undefined {
  const { runtime } = event.req as H3Event["req"];
  const env: unknown = runtime?.cloudflare?.env;
  return env && typeof env === "object"
    ? (env as Record<string, unknown>)
    : undefined;
}
