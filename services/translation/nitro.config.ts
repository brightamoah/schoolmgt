import type { NitroConfig } from "nitropack/types";

const config: NitroConfig = {
  preset: "cloudflare-module",
  srcDir: "src",
  compatibilityDate: "2026-01-01",
  runtimeConfig: {
    // Shared secret required on every /internal/** request (NITRO_INTERNAL_SERVICE_TOKEN).
    internalServiceToken: "",
    azureTranslatorKey: "",
    azureTranslatorRegion: "",
    azureTranslatorEndpoint: "https://api.cognitive.microsofttranslator.com",
  },
  experimental: {
    openAPI: true,
  },
  openAPI: {
    route: "/openapi.json",
    production: false,
    meta: {
      title: "Athena Translation API",
      description: "Internal text translation through Azure Translator.",
      version: "0.1.0",
    },
    ui: {
      swagger: {
        route: "/docs",
      },
      scalar: false,
    },
  },
  imports: {
    autoImport: true,
  },
};

export default config;
