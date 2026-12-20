import type { MailSettingsView } from "@athena/contracts";
import { mailSettingsQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineEventHandler, getValidatedQuery } from "h3";
import { defineRouteMeta } from "nitropack/runtime";
import { findMailSettingsByTenant } from "../../../../queries/notification/mailSettings";
import { getDatabase } from "../../../../utils/db";
import { defaultMailSettingsView } from "../../../../utils/mailConfig";

defineRouteMeta({
  openAPI: {
    tags: ["mail"],
    summary: "Read the effective mail settings for a tenant",
    description:
      "Returns the tenant SMTP settings without the password, or the sender identity of the "
      + "application default.",
    operationId: "getMailSettings",
    responses: {
      200: { description: "Effective mail settings" },
    },
  },
});

export default defineEventHandler(async (event) => {
  const { tenant_id: tenantId } = await getValidatedQuery(event, mailSettingsQuerySchema.parse);
  const db = getDatabase(event);
  const settings = await withTenant(db, tenantId, tx => findMailSettingsByTenant(tx, tenantId));

  const view: MailSettingsView = settings
    ? {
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
      }
    : defaultMailSettingsView(event);

  return { data: view };
});
