import type { MailPurpose, MailSenders, MailSettingsView } from "@athena/contracts";
import type { DbClient, MailSenderOverrides, MailSettings } from "@athena/database";
import type { MailSettingsSource, SmtpConfig } from "../types/mail";
import { decryptSecret } from "@athena/platform";
import { HTTPError } from "nitro";
import { useRuntimeConfig } from "nitro/runtime-config";
import { findMailSettingsByTenant } from "../queries/notification/mailSettings";
import { getMailKeyring, mailSecretContext } from "./keyring";

type ResolvedMailConfig = {
  source: MailSettingsSource;
  smtp: SmtpConfig;
};

const DEFAULT_SENDER_KEYS: Record<MailPurpose, string> = {
  account: "defaultMailFromAccount",
  invitation: "defaultMailFromInvitation",
  admissions: "defaultMailFromAdmissions",
};

/** Every purpose, with null where the school set nothing. */
export function toMailSenders(saved: MailSenderOverrides): MailSenders {
  const empty = { from_email: null, reply_to: null };
  return {
    account: {
      ...empty,
      ...saved.account,
    },
    invitation: {
      ...empty,
      ...saved.invitation,
    },
    admissions: {
      ...empty,
      ...saved.admissions,
    },
  };
}

/** The application's own mail server, with the sender for this purpose. */
export function defaultSmtpConfig(purpose?: MailPurpose): SmtpConfig {
  const config = useRuntimeConfig();
  const host = String(config["defaultSmtpHost"] ?? "");
  const username = String(config["defaultSmtpUser"] ?? "");
  const password = String(config["defaultSmtpPassword"] ?? "");
  const fromEmail = String(config["defaultMailFromEmail"] ?? "");
  const port = Number(config["defaultSmtpPort"] ?? 587);

  if (!host || !username || !password || !fromEmail) {
    throw new HTTPError({
      status: 500,
      statusText: "DEFAULT_SMTP_NOT_CONFIGURED",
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
    fromEmail: (purpose && String(config[DEFAULT_SENDER_KEYS[purpose]] ?? "")) || fromEmail,
    replyTo: String(config["defaultMailReplyTo"] ?? "") || null,
  };
}

/**
 * Tenant SMTP wins whenever it exists and is active. Everything else (signup, invitations,
 * pre-onboarding actions) falls back to the application SMTP. Either way the purpose decides the
 * sender address, and a purpose without its own uses the main one. Run inside `withTenant`.
 */
export async function resolveMailConfig(
  db: DbClient,
  tenantId: string,
  purpose: MailPurpose,
): Promise<ResolvedMailConfig> {
  const settings = await findMailSettingsByTenant(db, tenantId);

  if (!settings || settings.status !== "active") {
    return {
      source: "default",
      smtp: defaultSmtpConfig(purpose),
    };
  }

  let password: string;
  try {
    password = await decryptSecret(settings.passwordCiphertext, {
      keyring: getMailKeyring(),
      context: mailSecretContext(tenantId),
    });
  }
  catch {
    throw new HTTPError({
      status: 500,
      statusText: "MAIL_SETTINGS_UNREADABLE",
      message:
        "The stored SMTP password could not be decrypted. Re-enter the institution SMTP settings.",
    });
  }

  const sender = toMailSenders(settings.senders)[purpose];

  return {
    source: "tenant",
    smtp: {
      host: settings.host,
      port: settings.port,
      secure: settings.secure,
      username: settings.username,
      password,
      fromName: settings.fromName,
      fromEmail: sender.from_email ?? settings.fromEmail,
      replyTo: sender.reply_to ?? settings.replyTo,
    },
  };
}

/** A school's own mail settings, without the password. */
export function tenantMailSettingsView(settings: MailSettings): MailSettingsView {
  return {
    configured: true,
    source: "tenant",
    status: settings.status,
    provider: settings.provider,
    host: settings.host,
    port: settings.port,
    secure: settings.secure,
    username: settings.username,
    from_name: settings.fromName,
    from_email: settings.fromEmail,
    reply_to: settings.replyTo,
    senders: toMailSenders(settings.senders),
  };
}

/** The platform default as seen by a tenant admin: sender identity only, no server or account. */
export function defaultMailSettingsView(): MailSettingsView {
  const smtp = defaultSmtpConfig();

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
    senders: null,
  };
}
