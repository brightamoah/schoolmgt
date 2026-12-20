import type { NitroConfig } from "nitropack/types";

const config: NitroConfig = {
  preset: "cloudflare-module",
  srcDir: "src",
  compatibilityDate: "2026-01-01",
  runtimeConfig: {
    // Shared secret required on every /internal/** request (NITRO_INTERNAL_SERVICE_TOKEN).
    internalServiceToken: "",
    databaseUrl: "",
    notificationServiceUrl: "",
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
      },
      scalar: false,
    },
  },
};

export default config;
