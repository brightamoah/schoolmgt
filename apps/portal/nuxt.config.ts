import { fileURLToPath } from "node:url";

export default defineNuxtConfig({
  compatibilityDate: "latest",

  future: {
    compatibilityVersion: 5,
  },

  devtools: {
    enabled: true,
    timeline: {
      enabled: true,
    },
  },

  imports: {
    autoImport: true,
  },

  modules: [
    "@nuxt/ui",
    "nuxt-auth-utils",
    "@nuxtjs/i18n",
    "@nuxt/eslint",
    "@nuxt/image",
    "@formkit/auto-animate/nuxt",
  ],

  app: {
    pageTransition: { name: "page", mode: "out-in" },
    layoutTransition: { name: "layout", mode: "out-in" },
  },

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
      // `localePath("/learners")`: the typed version takes route names only.
      typedPages: false,
    },
  },

  build: {
    transpile: ["@athena/contracts", "@athena/domain-kit", "@athena/platform"],
  },
  runtimeConfig: {
    // nuxt-auth-utils seals the session cookie with a key derived from this (NUXT_APP_SECRET,
    // 32+ chars, validated at server start).
    appSecret: "",
    // The secret before it was changed, so devices can still open what they keep (NUXT_PREVIOUS_APP_SECRET).
    // Remove it a week after the change.
    previousAppSecret: "",
    // Shared secret presented on every internal service call (NUXT_INTERNAL_SERVICE_TOKEN).
    internalServiceToken: "",
    // Cloudflare Turnstile on public forms; off while empty (NUXT_TURNSTILE_SECRET_KEY).
    turnstileSecretKey: "",
    // The owner console's own address (NUXT_CONSOLE_URL). Development uses http://console.localhost.
    consoleUrl: "",
    // Cloudflare Access in front of the console; the portal checks its signature once both are set
    // (NUXT_CLOUDFLARE_ACCESS_TEAM, NUXT_CLOUDFLARE_ACCESS_AUDIENCE).
    cloudflareAccessTeam: "",
    cloudflareAccessAudience: "",
    tenantServiceUrl: "http://localhost:3002",
    identityServiceUrl: "http://localhost:3003",
    academicServiceUrl: "http://localhost:3008",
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
      // NUXT_PUBLIC_TURNSTILE_SITE_KEY
      turnstileSiteKey: "",
      i18n: {
        // Fallback only. Canonical and hreflang links dynamically use the request-aware tenant host.
        baseUrl: "https://portal.athena.edu",
      },
    },
  },
  // Every icon of the pages that open without internet, which could not ask for them then.
  icon: {
    clientBundle: {
      scan: {
        globInclude: [
          "app/components/{academics,announcements,app,assessment,attendance,dashboard,doodle,family,fees,form,learners,offline,organisation,requests,schedule}/**/*.vue",
          "app/composables/*.ts",
          "app/layouts/*.vue",
          "app/pages/{academics,assessment,attendance,schedule}/*.vue",
          "app/pages/learners/*.vue",
          "app/pages/fees/{index,structures,payments,receipt}.vue",
          "app/pages/{academics,announcements,assessment,attendance,dashboard,family,fees,organisation,requests,schedule,settings}.vue",
          "app/pages/settings/offline.vue",
          "app/pages/auth/offline.vue",
          "app/utils/{assessment,attendance,schedule}.ts",
        ],
        globExclude: ["node_modules"],
      },
    },
  },
  routeRules: {
    // Starts the app in the browser without a rendered page; the service worker keeps it (public/sw.js).
    "/offline-app": { ssr: false },
    "/**": {
      headers: {
        "x-content-type-options": "nosniff",
        "x-frame-options": "DENY",
        "referrer-policy": "strict-origin-when-cross-origin",
        "permissions-policy": "camera=(), microphone=(), geolocation=()",
      },
    },
    "/__nuxt_devtools__/**": {
      headers: {
        "x-frame-options": "SAMEORIGIN",
      },
    },
    "/__devtools/**": {
      headers: {
        "x-frame-options": "SAMEORIGIN",
      },
    },
  },

  // Browsers remember for a year that this address is HTTPS only. Without `includeSubDomains`: the
  // temporary domain has other sites on it.
  $production: {
    routeRules: {
      "/**": {
        headers: {
          "strict-transport-security": "max-age=31536000",
        },
      },
    },
  },

  // Drafts while developing; deployed code keeps them in Cloudflare KV (server/utils/drafts.ts).
  $development: {
    nitro: {
      kv: {
        drafts: {
          driver: "fs",
          base: fileURLToPath(new URL("./.data/drafts", import.meta.url)),
        },
      },
    },
  },

  vite: {
    optimizeDeps: {
      // Loaded on the first PDF. Prepared at the start, or development reloads the page at that moment.
      include: ["dexie", "jspdf"],
    },
  },

  nitro: {
    preset: "cloudflare_module",
    // Deploy with wrangler.jsonc and --env. The config Nitro would generate cannot hold environments.
    cloudflare: { deployConfig: false },
    // `pnpm dev` calls the services by URL and needs no Cloudflare bindings, and Nuxt's development
    // code cannot start inside the Workers emulator. Production still runs on Workers.
    devServer: { runner: "node-worker" },
    experimental: {
      openAPI: true,
    },
    openAPI: {
      route: "/openapi.json",
      production: false,
      meta: {
        title: "Athena Portal API",
        description: "Portal authentication, school setup, learners, admissions, attendance, assessment, fees, schedule, announcements, family and owner console.",
        version: "0.1.0",
      },
      ui: {
        swagger: {
          route: "/docs",
          docExpansion: "none",
          filter: true,
          tagsSorter: "alpha",
          deepLinking: true,
        },
        scalar: false,
      },
    },
  },
});
