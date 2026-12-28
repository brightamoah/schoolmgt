import { definePlugin } from "nitro";
import { useRuntimeConfig } from "nuxt/server";

export default definePlugin(() => {
  const config = useRuntimeConfig();

  if (!config.appSecret || config.appSecret.length < 32) {
    throw new Error(
      "NUXT_APP_SECRET is required and must be at least 32 characters. Sessions cannot be sealed safely.",
    );
  }

  if (!config.internalServiceToken || config.internalServiceToken.length < 32) {
    throw new Error("NUXT_INTERNAL_SERVICE_TOKEN is required and must be at least 32 characters.");
  }

  if (Boolean(config.turnstileSecretKey) !== Boolean(config.public.turnstileSiteKey)) {
    // Not fatal: the site key arrives with a deploy and the secret separately, so one is always first.
    console.error("[portal] The human check is OFF: set both NUXT_TURNSTILE_SECRET_KEY and NUXT_PUBLIC_TURNSTILE_SITE_KEY.");
  }

  if (Boolean(config.cloudflareAccessTeam) !== Boolean(config.cloudflareAccessAudience)) {
    console.error("[portal] The owner console is CLOSED: set both NUXT_CLOUDFLARE_ACCESS_TEAM and NUXT_CLOUDFLARE_ACCESS_AUDIENCE, or neither.");
  }

  for (const [key, value] of [
    ["tenantServiceUrl", config.tenantServiceUrl],
    ["identityServiceUrl", config.identityServiceUrl],
    ["notificationServiceUrl", config.notificationServiceUrl],
    ["translationServiceUrl", config.translationServiceUrl],
  ] as const) {
    if (!URL.canParse(value)) {
      throw new Error(`${key} must be a valid URL.`);
    }
  }
});
