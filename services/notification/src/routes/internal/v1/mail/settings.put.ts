import type { MailSettingsView } from "@athena/contracts";
import { mailSettingsWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { uuidv7 } from "@athena/domain-kit";
import { encryptSecret } from "@athena/platform";
import { createError, defineEventHandler, readValidatedBody } from "h3";
import { defineRouteMeta } from "nitropack/runtime";
import { upsertMailSettings } from "../../../../queries/notification/mailSettings";
import { getDatabase } from "../../../../utils/db";
import { getMailKeyring, mailSecretContext } from "../../../../utils/keyring";

defineRouteMeta({
  openAPI: {
    tags: ["mail"],
    summary: "Create or replace a tenant SMTP configuration",
    description:
      "Encrypts the SMTP password at rest (AES-256-GCM, tenant-bound). Once active, this server is "
      + "used for all mail sent for the tenant.",
    operationId: "putMailSettings",
    responses: {
      200: { description: "Mail settings saved" },
    },
  },
});

export default defineEventHandler(async (event) => {
  const input = await readValidatedBody(event, mailSettingsWithTenantRequestSchema.parse);
  const db = getDatabase(event);

  const { ciphertext, keyVersion } = await encryptSecret(input.password, {
    keyring: getMailKeyring(event),
    context: mailSecretContext(input.tenant_id),
  });

  const saved = await withTenant(db, input.tenant_id, tx =>
    upsertMailSettings(tx, {
      id: uuidv7(),
      tenantId: input.tenant_id,
      host: input.host,
      port: input.port,
      secure: input.secure,
      username: input.username,
      passwordCiphertext: ciphertext,
      passwordKeyVersion: keyVersion,
      fromName: input.from_name,
      fromEmail: input.from_email,
      replyTo: input.reply_to ?? null,
    }));

  if (!saved) {
    throw createError({ statusCode: 500, statusMessage: "MAIL_SETTINGS_NOT_SAVED" });
  }

  const view: MailSettingsView = {
    configured: true,
    source: "tenant",
    status: saved.status,
    provider: saved.provider,
    host: saved.host,
    port: saved.port,
    secure: saved.secure,
    username: saved.username,
    from_name: saved.fromName,
    from_email: saved.fromEmail,
    reply_to: saved.replyTo,
  };

  return { data: view };
});
