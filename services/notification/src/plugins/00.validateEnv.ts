import { emailSchema } from "@athena/contracts";
import { definePlugin } from "nitro";
import { useRuntimeConfig } from "nitro/runtime-config";

export default definePlugin(() => {
  const config = useRuntimeConfig();
  const internalServiceToken = config["internalServiceToken"];

  if (typeof internalServiceToken !== "string" || internalServiceToken.length < 32) {
    throw new Error("NITRO_INTERNAL_SERVICE_TOKEN is required and must be at least 32 characters.");
  }

  const required: Array<[string, unknown]> = [
    ["databaseUrl", config["databaseUrl"]],
    ["mailEncryptionKey", config["mailEncryptionKey"]],
    ["defaultSmtpHost", config["defaultSmtpHost"]],
    ["defaultSmtpUser", config["defaultSmtpUser"]],
    ["defaultSmtpPassword", config["defaultSmtpPassword"]],
    ["defaultMailFromEmail", config["defaultMailFromEmail"]],
  ];

  for (const [key, value] of required) {
    if (typeof value !== "string" || value.length === 0) {
      throw new Error(`NITRO_${key.replace(/([A-Z])/g, "_$1").toUpperCase()} is required.`);
    }
  }

  for (const key of [
    "defaultMailFromAccount",
    "defaultMailFromInvitation",
    "defaultMailFromAdmissions",
    "defaultMailReplyTo",
  ]) {
    const value = config[key];
    if (value && !emailSchema.safeParse(value).success) {
      throw new Error(`NITRO_${key.replace(/([A-Z])/g, "_$1").toUpperCase()} must be an email address, or empty.`);
    }
  }

  if (String(config["mailEncryptionKey"]).length < 32) {
    throw new Error("NITRO_MAIL_ENCRYPTION_KEY must be at least 32 characters.");
  }

  const port = Number(config["defaultSmtpPort"]);
  if (port !== 465 && port !== 587) {
    throw new Error("NITRO_DEFAULT_SMTP_PORT must be 465 (TLS) or 587 (STARTTLS).");
  }

  const keyVersion = Number(config["mailEncryptionKeyVersion"]);
  if (!Number.isInteger(keyVersion) || keyVersion < 1) {
    throw new Error("NITRO_MAIL_ENCRYPTION_KEY_VERSION must be a positive integer.");
  }
});
