import type { MailSettingsView } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import type { H3Event } from "h3";
import type { MailSettingsSource, SmtpConfig } from "../types/mail";
import { decryptSecret } from "@athena/platform";
import { createError } from "h3";
import { useRuntimeConfig } from "nitropack/runtime";
import { findMailSettingsByTenant } from "../queries/notification/mailSettings";
import { getMailKeyring, mailSecretContext } from "./keyring";

type ResolvedMailConfig = {
  source: MailSettingsSource;
  smtp: SmtpConfig;
};

function defaultSmtpConfig(event: H3Event): SmtpConfig {
  const config = useRuntimeConfig(event);
  const host = String(config["defaultSmtpHost"] ?? "");
  const username = String(config["defaultSmtpUser"] ?? "");
  const password = String(config["defaultSmtpPassword"] ?? "");
  const fromEmail = String(config["defaultMailFromEmail"] ?? "");
  const port = Number(config["defaultSmtpPort"] ?? 587);

  if (!host || !username || !password || !fromEmail) {
    throw createError({
      statusCode: 500,
      statusMessage: "DEFAULT_SMTP_NOT_CONFIGURED",
      message: "The application default SMTP settings are incomplete.",
    });
  }

  return {
    host,
    port,
    // Implicit TLS only on 465; 587 negotiates STARTTLS.
    secure: port === 465,
    username,
    password,
    fromName: String(config["defaultMailFromName"] ?? "Athena"),
    fromEmail,
    replyTo: null,
  };
}

/**
 * Tenant SMTP wins whenever it exists and is active. Everything else (signup, invitations,
 * pre-onboarding actions) falls back to the application SMTP. Run inside `withTenant`.
 */
export async function resolveMailConfig(
  event: H3Event,
  db: DbClient,
  tenantId: string,
): Promise<ResolvedMailConfig> {
  const settings = await findMailSettingsByTenant(db, tenantId);

  if (!settings || settings.status !== "active") {
    return {
      source: "default",
      smtp: defaultSmtpConfig(event),
    };
  }

  let password: string;
  try {
    password = await decryptSecret(settings.passwordCiphertext, {
      keyring: getMailKeyring(event),
      context: mailSecretContext(tenantId),
    });
  }
  catch {
    throw createError({
      statusCode: 500,
      statusMessage: "MAIL_SETTINGS_UNREADABLE",
      message:
        "The stored SMTP password could not be decrypted. Re-enter the institution SMTP settings.",
    });
  }

  return {
    source: "tenant",
    smtp: {
      host: settings.host,
      port: settings.port,
      secure: settings.secure,
      username: settings.username,
      password,
      fromName: settings.fromName,
      fromEmail: settings.fromEmail,
      replyTo: settings.replyTo ?? null,
    },
  };
}

/** The platform default as seen by a tenant admin: sender identity only, no server or account. */
export function defaultMailSettingsView(event: H3Event): MailSettingsView {
  const smtp = defaultSmtpConfig(event);

  return {
    configured: false,
    source: "default",
    status: "active",
    provider: "smtp",
    host: null,
    port: null,
    secure: null,
    username: null,
    from_name: smtp.fromName,
    from_email: smtp.fromEmail,
    reply_to: null,
  };
}
