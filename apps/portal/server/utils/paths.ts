import type { H3Event } from "h3";

/** Paths that never need tenant or session context. */
export function isPublicAssetPath(path: string): boolean {
  return path.startsWith("/_nuxt")
    || path.startsWith("/__nuxt")
    || path.startsWith("/_ipx")
    || path.startsWith("/api/health")
    || path.startsWith("/api/debug")
    || /\.[a-z0-9]+$/i.test(path.split("?")[0] ?? "");
}

/** Cloudflare bindings for this request, when running on Workers. */
export function getCloudflareEnv(event: H3Event): Record<string, unknown> | undefined {
  const context: unknown = event.context;
  if (!context || typeof context !== "object" || !("cloudflare" in context)) return undefined;

  const cloudflare: unknown = context.cloudflare;
  if (!cloudflare || typeof cloudflare !== "object" || !("env" in cloudflare)) return undefined;

  const env: unknown = cloudflare.env;
  return env && typeof env === "object"
    ? (env as Record<string, unknown>)
    : undefined;
}
