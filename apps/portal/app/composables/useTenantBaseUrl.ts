/**
 * Resolves the request-aware base URL for the active tenant.
 *
 * In production, requests reach Cloudflare on a tenant's domain (e.g. https://akoma.athena.edu
 * or a custom domain https://portal.myschool.org). In local development, requests hit http://<slug>.localhost:3000.
 *
 * When no request host or tenant domain is available (e.g. prerendering, background jobs or unmapped hosts),
 * it falls back to `runtimeConfig.public.i18n.baseUrl` (configured via NUXT_PUBLIC_I18N_BASE_URL).
 */
export function useTenantBaseUrl(): ComputedRef<string> {
  const config = useRuntimeConfig();
  const requestUrl = useRequestURL({ xForwardedHost: true, xForwardedProto: true });
  const { host: tenantHost } = useTenant();

  return computed<string>(() => {
    // 1. Fallback base URL configured via NUXT_PUBLIC_I18N_BASE_URL (defaults to public portal origin)
    const fallback = (config.public.i18n?.baseUrl as string) || "https://portal.athena.edu";

    // 2. Protocol resolution:
    // Respect x-forwarded-proto or requestUrl. In production, ensure HTTPS unless explicitly HTTP localhost.
    let protocol = requestUrl.protocol || "http:";
    if (!import.meta.dev && protocol !== "https:") {
      protocol = "https:";
    }

    // 3. Host resolution:
    // Prefer tenant's resolved primary host, then incoming request host
    const effectiveHost = tenantHost.value || requestUrl.host;
    if (effectiveHost && effectiveHost !== "null") {
      // In local dev, preserve port if not already present in effectiveHost
      if (import.meta.dev && requestUrl.port && !effectiveHost.includes(":")) {
        return `${protocol}//${effectiveHost}:${requestUrl.port}`;
      }
      return `${protocol}//${effectiveHost}`;
    }

    return fallback;
  });
}
