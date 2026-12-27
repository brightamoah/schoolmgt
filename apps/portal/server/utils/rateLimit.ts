import type { RequestEvent } from "nuxt/server";
import { createError, getRequestHeader, getRequestIP } from "nuxt/server";

type RateLimitBinding = {
  limit: (options: { key: string }) => Promise<{ success: boolean }>;
};

type Bucket = { count: number; resetAt: number };

/**
 * Requests per minute and key. Mirrors the bindings in wrangler.jsonc. `bulk` is for signed-in staff
 * inviting a whole class or team one after the other. `drafts` saves on its own while someone types,
 * and counts per person only: a whole school often shares one internet address.
 */
const LIMITERS = {
  auth: { binding: "AUTH_RATE_LIMITER", perMinute: 10, byIp: true },
  bulk: { binding: "BULK_RATE_LIMITER", perMinute: 60, byIp: true },
  drafts: { binding: "DRAFT_RATE_LIMITER", perMinute: 12, byIp: false },
} as const;
type Limiter = keyof typeof LIMITERS;

const DEV_WINDOW_MS = 60_000;
const devBuckets = new Map<string, Bucket>();

function devLimit(key: string, perMinute: number): boolean {
  const now = Date.now();
  const bucket = devBuckets.get(key);

  if (!bucket || bucket.resetAt <= now) {
    if (devBuckets.size > 10_000) devBuckets.clear();
    devBuckets.set(key, { count: 1, resetAt: now + DEV_WINDOW_MS });
    return true;
  }

  bucket.count += 1;
  return bucket.count <= perMinute;
}

function getBinding(event: RequestEvent, name: string): RateLimitBinding | undefined {
  const binding = getCloudflareEnv(event)?.[name];
  return binding && typeof binding === "object" && "limit" in binding
    ? (binding as RateLimitBinding)
    : undefined;
}

function clientIp(event: RequestEvent): string {
  return getRequestHeader(event, "cf-connecting-ip")
    ?? getRequestIP(event, { xForwardedFor: false })
    ?? "unknown";
}

/**
 * Throttles an auth action per client IP and, when given, per subject (for example the email).
 * Uses the Workers Rate Limiting binding in production; the in-memory fallback is for local
 * development only and a missing binding fails closed outside dev.
 */
export async function enforceRateLimit(
  event: RequestEvent,
  action: string,
  subject?: string,
  limiter: Limiter = "auth",
): Promise<void> {
  const { binding: bindingName, perMinute, byIp } = LIMITERS[limiter];
  const scope = event.context.systemAddress
    ? "system"
    : (await resolveTenant(event)).id;
  const keys = byIp || !subject
    ? [`${action}:${scope}:ip:${clientIp(event)}`]
    : [];
  if (subject) keys.push(`${action}:${scope}:subject:${subject.toLowerCase()}`);

  const binding = getBinding(event, bindingName);

  if (!binding && !import.meta.dev) {
    console.error(`[portal] ${bindingName} binding is missing; refusing the request.`);
    throw createError({ status: 503, statusText: "SERVICE_UNAVAILABLE" });
  }

  for (const key of keys) {
    const allowed = binding
      ? (await binding.limit({ key })).success
      : devLimit(key, perMinute);

    if (!allowed) {
      event.res.headers.set("retry-after", "60");
      throw createError({
        status: 429,
        statusText: "RATE_LIMITED",
        message: "Too many attempts. Wait a minute and try again.",
      });
    }
  }
}
