import { defineConfig } from "nitro";

export default defineConfig({
  preset: "cloudflare_module",
  serverDir: "./src",
  compatibilityDate: "latest",
  // Deploy with wrangler.jsonc and --env. The config Nitro would generate cannot hold environments.
  cloudflare: { deployConfig: false },
  // `pnpm dev` runs in Node, so requests share one database connection. Deployed, it runs on Workers.
  devServer: { runner: "node-worker" },
  runtimeConfig: {
    // Shared secret required on every /internal/** request (NITRO_INTERNAL_SERVICE_TOKEN).
    internalServiceToken: "",
    databaseUrl: "",
    // Encrypts authenticator-app secrets (NITRO_TWO_FACTOR_ENCRYPTION_KEY, 32+ characters).
    twoFactorEncryptionKey: "",
    notificationServiceUrl: "",
    // What follows a school's short name in its address, such as `.athena.example`
    // (NITRO_SCHOOL_HOST_SUFFIX). `.localhost` in development.
    schoolHostSuffix: "",
  },
  experimental: {
    openAPI: true,
  },
  openAPI: {
    route: "/openapi.json",
    production: false,
    meta: {
      title: "Athena Identity API",
      description: "Users, profiles, sessions, MFA, SCIM and account lifecycle.",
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
