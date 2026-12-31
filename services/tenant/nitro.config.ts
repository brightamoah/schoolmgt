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
  },
  experimental: {
    openAPI: true,
  },
  openAPI: {
    route: "/openapi.json",
    production: false,
    meta: {
      title: "Athena Tenant API",
      description: "Tenant lifecycle, institutions, plans, entitlements and cells.",
      version: "0.1.0",
    },
    ui: {
      swagger: {
        route: "/docs",
        filter: true,
        tagsSorter: "alpha",
        deepLinking: true,
      },
      scalar: false,
    },
  },
});
