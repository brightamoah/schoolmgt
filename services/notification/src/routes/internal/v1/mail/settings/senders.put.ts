import { mailSendersWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta, HTTPError } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { updateMailSenders } from "../../../../../queries/notification/mailSettings";
import { getDatabase } from "../../../../../utils/db";
import { tenantMailSettingsView } from "../../../../../utils/mailConfig";

defineRouteMeta({
  openAPI: {
    tags: ["mail"],
    summary: "Set a tenant's sender address for each kind of email",
    description: "Only for tenants with their own SMTP server: the application's server decides its own senders.",
    operationId: "putMailSenders",
    responses: {
      200: { description: "Senders saved" },
      409: { description: "MAIL_SERVER_NOT_SET" },
    },
  },
});

export default defineHandler(async (event) => {
  const { tenant_id: tenantId, ...senders } = await readValidatedBody(event, mailSendersWithTenantRequestSchema.parse);
  const saved = await withTenant(getDatabase(event), tenantId, tx => updateMailSenders(tx, tenantId, senders));

  if (!saved) {
    throw new HTTPError({
      status: 409,
      statusText: "MAIL_SERVER_NOT_SET",
      message: "Save your own mail server before choosing sender addresses.",
    });
  }

  return {
    data: tenantMailSettingsView(saved),
  };
});
