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
    // DeepL API key (NITRO_DEEPL_API_KEY). Free keys end in ":fx" and use api-free.deepl.com.
    deeplApiKey: "",
    // Optional endpoint override (NITRO_DEEPL_API_URL); derived from the key when empty.
    deeplApiUrl: "",
  },
  experimental: {
    openAPI: true,
  },
  openAPI: {
    route: "/openapi.json",
    production: false,
    meta: {
      title: "Athena Translation API",
      description: "Internal text translation through DeepL.",
      version: "0.1.0",
    },
    ui: {
      swagger: {
        route: "/docs",
      },
      scalar: false,
    },
  },
});
