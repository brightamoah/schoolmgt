import { mailSettingsQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { findMailSettingsByTenant } from "../../../../queries/notification/mailSettings";
import { getDatabase } from "../../../../utils/db";
import { defaultMailSettingsView, tenantMailSettingsView } from "../../../../utils/mailConfig";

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

export default defineHandler(async (event) => {
  const { tenant_id: tenantId } = await getValidatedQuery(event, mailSettingsQuerySchema.parse);
  const db = getDatabase(event);
  const settings = await withTenant(db, tenantId, tx => findMailSettingsByTenant(tx, tenantId));

  return {
    data: settings
      ? tenantMailSettingsView(settings)
      : defaultMailSettingsView(),
  };
});
