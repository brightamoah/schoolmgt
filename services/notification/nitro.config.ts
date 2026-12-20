import type { NitroConfig } from "nitropack/types";

const config: NitroConfig = {
  preset: "cloudflare-module",
  srcDir: "src",
  compatibilityDate: "2026-01-01",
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
      },
      scalar: false,
    },
  },
};

export default config;
