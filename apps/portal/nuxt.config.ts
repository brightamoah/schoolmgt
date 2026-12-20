export default defineNuxtConfig({
  compatibilityDate: "2026-11-10",
  devtools: { enabled: true },

  imports: {
    autoImport: true,
  },

  modules: [
    "@nuxt/ui",
    "nuxt-auth-utils",
    "@nuxtjs/i18n",
    "@nuxt/eslint",
    "@nuxt/image",
  ],

  eslint: {
    config: {
      standalone: false,
    },
  },

  css: ["~/assets/css/main.css"],

  i18n: {
    baseUrl: "https://portal.athena.edu",
    locales: [
      {
        code: "en",
        language: "en-US",
        name: "English",
        file: "en.json",
      },
      {
        code: "fr",
        language: "fr-FR",
        name: "Français",
        file: "fr.json",
      },
      {
        code: "es",
        language: "es-ES",
        name: "Español",
        file: "es.json",
      },
    ],
    defaultLocale: "en",
    strategy: "prefix_except_default",
    langDir: "locales",
    detectBrowserLanguage: {
      useCookie: true,
      cookieKey: "athena_locale",
      redirectOn: "root",
      fallbackLocale: "en",
    },
    experimental: {
      typedOptionsAndMessages: "default",
    },
  },

  build: {
    transpile: ["@athena/contracts", "@athena/platform"],
  },
  runtimeConfig: {
    // nuxt-auth-utils seals the session cookie with a key derived from this (NUXT_APP_SECRET,
    // 32+ chars, validated at server start).
    appSecret: "",
    // Shared secret presented on every internal service call (NUXT_INTERNAL_SERVICE_TOKEN).
    internalServiceToken: "",
    tenantServiceUrl: "http://localhost:3002",
    identityServiceUrl: "http://localhost:3003",
    notificationServiceUrl: "http://localhost:3006",
    translationServiceUrl: "http://localhost:3007",
    // nuxt-auth-utils session cookie options (sealed with appSecret).
    session: {
      name: "athena-session",
      // Matches the 8 h identity session; the portal also re-validates it with identity.
      maxAge: 60 * 60 * 8,
      cookie: {
        sameSite: "lax",
        httpOnly: true,
        secure: true,
      },
    },
    public: {
      appName: "Athena",
      i18n: {
        // Fallback only. Canonical and hreflang links dynamically use the request-aware tenant host.
        baseUrl: "https://portal.athena.edu",
      },
    },
  },
  routeRules: {
    "/**": {
      headers: {
        "x-content-type-options": "nosniff",
        "x-frame-options": "DENY",
        "referrer-policy": "strict-origin-when-cross-origin",
        "permissions-policy": "camera=(), microphone=(), geolocation=()",
      },
    },
  },

  nitro: {
    preset: "cloudflare-module",
  },
});
