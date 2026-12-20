import type { SecretKeyring } from "@athena/platform";
import type { H3Event } from "h3";
import { createError } from "h3";
import { useRuntimeConfig } from "nitropack/runtime";

/**
 * Builds the SMTP password keyring from runtime config:
 * - NITRO_MAIL_ENCRYPTION_KEY + NITRO_MAIL_ENCRYPTION_KEY_VERSION: the key used for new writes.
 * - NITRO_MAIL_ENCRYPTION_PREVIOUS_KEYS: "<version>:<key>,..." kept for decryption during rotation.
 */
export function getMailKeyring(event: H3Event): SecretKeyring {
  const config = useRuntimeConfig(event);
  const currentKey = String(config["mailEncryptionKey"] ?? "");
  const currentVersion = Number(config["mailEncryptionKeyVersion"] ?? 1);

  if (currentKey.length < 32 || !Number.isInteger(currentVersion) || currentVersion < 1) {
    throw createError({
      statusCode: 500,
      statusMessage: "MAIL_KEY_NOT_CONFIGURED",
      message: "The mail encryption key is not configured.",
    });
  }

  const keyring: Record<number, string> = {};
  for (const entry of String(config["mailEncryptionPreviousKeys"] ?? "").split(",")) {
    const separator = entry.indexOf(":");
    if (separator === -1) continue;
    const version = Number(entry.slice(0, separator).trim());
    const key = entry.slice(separator + 1).trim();
    if (Number.isInteger(version) && version < currentVersion && key.length >= 32) {
      keyring[version] = key;
    }
  }
  keyring[currentVersion] = currentKey;

  return keyring;
}

/** Ciphertexts are bound to their tenant so a row copied to another tenant cannot be decrypted. */
export function mailSecretContext(tenantId: string): string {
  return `notification.mail_settings:${tenantId}`;
}
