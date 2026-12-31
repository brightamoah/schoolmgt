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
    // AES-256-GCM key material for tenant SMTP passwords (HKDF-derived, tenant-bound).
    mailEncryptionKey: "",
    // Version recorded with new ciphertexts; bump it together with a new key to rotate.
    mailEncryptionKeyVersion: 1,
    // Retired keys still accepted for decryption: "1:old-key,2:older-key".
    mailEncryptionPreviousKeys: "",
    // Application fallback SMTP, used until a tenant configures its own server.
    defaultSmtpHost: "",
    defaultSmtpPort: 587,
    defaultSmtpUser: "",
    defaultSmtpPassword: "",
    defaultMailFromName: "Athena",
    defaultMailFromEmail: "",
    // Optional sender per kind of email; empty uses defaultMailFromEmail.
    defaultMailFromAccount: "",
    defaultMailFromInvitation: "",
    defaultMailFromAdmissions: "",
    // Optional address that receives the replies, such as support@.
    defaultMailReplyTo: "",
  },
  experimental: {
    openAPI: true,
  },
  openAPI: {
    route: "/openapi.json",
    production: false,
    meta: {
      title: "Athena Notification API",
      description: "Transactional email, tenant SMTP settings and delivery.",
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
