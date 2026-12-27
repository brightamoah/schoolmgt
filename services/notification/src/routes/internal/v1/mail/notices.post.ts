import { sendNoticesRequestSchema, sendNoticesResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { findTenantPrimaryColor } from "../../../../queries/tenant/tenants";
import { getDatabase } from "../../../../utils/db";
import { resolveMailConfig } from "../../../../utils/mailConfig";
import { sendSmtpMails } from "../../../../utils/mailer";
import { requirePublicSmtpHost } from "../../../../utils/smtpHost";
import { renderMail } from "../../../../utils/templates";

defineRouteMeta({
  openAPI: {
    tags: ["mail"],
    summary: "Send a few notices over one connection",
    description: "For announcements, reminders and absence alerts. Says for each notice whether it was accepted.",
    operationId: "sendNotices",
    responses: {
      200: { description: "Tried; see `sent`" },
    },
  },
});

export default defineHandler(async (event) => {
  const { tenant_id: tenantId, notices } = await readValidatedBody(event, sendNoticesRequestSchema.parse);
  const { resolved, color } = await withTenant(getDatabase(event), tenantId, async tx => ({
    resolved: await resolveMailConfig(tx, tenantId, "account"),
    color: await findTenantPrimaryColor(tx, tenantId),
  }));
  if (resolved.source === "tenant") await requirePublicSmtpHost(resolved.smtp.host);

  let sent: boolean[];
  try {
    const results = await sendSmtpMails(
      resolved.smtp,
      notices.map(({ to, data }) => ({
        to,
        ...renderMail("notice", data, color),
      })),
    );
    sent = results.map((result) => {
      if (!(result instanceof Error)) return true;
      console.error("[notification] a notice was refused", { tenantId, error: result.message });
      return false;
    });
  }
  catch (error) {
    console.error("[notification] SMTP connection failed", {
      tenantId,
      error: error instanceof Error
        ? error.message
        : String(error),
    });
    sent = notices.map(() => false);
  }
  return sendNoticesResponseSchema.parse({
    data: { sent },
  });
});
