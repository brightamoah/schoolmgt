import { mailTestWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta, HTTPError } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { findTenantPrimaryColor } from "../../../../../queries/tenant/tenants";
import { getDatabase } from "../../../../../utils/db";
import { resolveMailConfig } from "../../../../../utils/mailConfig";
import { sendSmtpMail } from "../../../../../utils/mailer";
import { requirePublicSmtpHost } from "../../../../../utils/smtpHost";
import { renderMail } from "../../../../../utils/templates";

defineRouteMeta({
  openAPI: {
    tags: ["mail"],
    summary: "Send a test message with the effective tenant SMTP settings",
    operationId: "testMailSettings",
    responses: {
      200: { description: "Test message accepted" },
      502: { description: "The SMTP server rejected the message" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, mailTestWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const { resolved, color } = await withTenant(db, input.tenant_id, async tx => ({
    resolved: await resolveMailConfig(tx, input.tenant_id, input.purpose),
    color: await findTenantPrimaryColor(tx, input.tenant_id),
  }));
  if (resolved.source === "tenant") await requirePublicSmtpHost(resolved.smtp.host);
  const rendered = renderMail("mail_test", {
    tenant_name: resolved.smtp.fromName,
  }, color);

  try {
    const result = await sendSmtpMail(resolved.smtp, {
      to: input.to,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
    });

    return {
      data: {
        delivered: result.delivered,
        transport: result.transport,
        source: resolved.source,
      },
    };
  }
  catch (error) {
    console.error("[notification] SMTP test failed", {
      tenantId: input.tenant_id,
      source: resolved.source,
      error: error instanceof Error
        ? error.message
        : String(error),
    });

    throw new HTTPError({
      status: 502,
      statusText: "MAIL_DELIVERY_FAILED",
      message: "The SMTP server rejected the test message. Check the host, port and credentials.",
    });
  }
});
