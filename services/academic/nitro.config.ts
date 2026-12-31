import { defineConfig } from "nitro";

export default defineConfig({
  preset: "cloudflare_module",
  serverDir: "./src",
  compatibilityDate: "latest",
  // Deploy with wrangler.jsonc and --env. The config Nitro would generate cannot hold environments.
  cloudflare: { deployConfig: false },
  // `pnpm dev` runs in Node, so requests share one database connection. Deployed, it runs on Workers.
  devServer: { runner: "node-worker" },
  $development: {
    handlers: [
      { route: "/**", middleware: true, handler: "./src/dev/bindings.ts" },
    ],
  },
  runtimeConfig: {
    // Shared secret required on every /internal/** request (NITRO_INTERNAL_SERVICE_TOKEN).
    internalServiceToken: "",
    databaseUrl: "",
    // Used only without a service binding, so in development.
    notificationServiceUrl: "http://localhost:3006",
  },
  experimental: {
    openAPI: true,
  },
  openAPI: {
    route: "/openapi.json",
    production: false,
    meta: {
      title: "Athena Academic API",
      description: "Academic structure, learners, admissions, attendance, assessment, fees, schedule, announcements and family.",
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
});
