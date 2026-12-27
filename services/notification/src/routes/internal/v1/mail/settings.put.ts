import { mailSettingsWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { uuidv7 } from "@athena/domain-kit";
import { encryptSecret } from "@athena/platform";
import { defineHandler, defineRouteMeta, HTTPError } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { upsertMailSettings } from "../../../../queries/notification/mailSettings";
import { getDatabase } from "../../../../utils/db";
import { getMailKeyring, mailSecretContext } from "../../../../utils/keyring";
import { tenantMailSettingsView } from "../../../../utils/mailConfig";
import { requirePublicSmtpHost } from "../../../../utils/smtpHost";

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

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, mailSettingsWithTenantRequestSchema.parse);
  await requirePublicSmtpHost(input.host);
  const db = getDatabase(event);

  const { ciphertext, keyVersion } = await encryptSecret(input.password, {
    keyring: getMailKeyring(),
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
    throw new HTTPError({ status: 500, statusText: "MAIL_SETTINGS_NOT_SAVED" });
  }

  return {
    data: tenantMailSettingsView(saved),
  };
});
