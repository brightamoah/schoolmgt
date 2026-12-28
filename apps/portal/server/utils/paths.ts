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

/**
 * Cloudflare bindings for this request, when running on Workers. While the server renders a page, it
 * calls its own API with a new request that has no bindings, only a copy of the page's context. So the
 * bindings are kept in the context (`00.tenant` does it for every request). Without them, those calls
 * would leave for `localhost`, which Cloudflare answers with 403.
 */
export function getCloudflareEnv(event: RequestEvent): Record<string, unknown> | undefined {
  const { runtime } = event.req as H3Event["req"];
  const env: unknown = runtime?.cloudflare?.env ?? event.context.cloudflareEnv;
  if (!env || typeof env !== "object") return undefined;

  event.context.cloudflareEnv = env as Record<string, unknown>;
  return event.context.cloudflareEnv;
}
