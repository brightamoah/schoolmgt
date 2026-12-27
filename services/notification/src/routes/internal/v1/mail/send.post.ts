import { mailPurposeOf, sendMailRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta, HTTPError } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { findTenantPrimaryColor } from "../../../../queries/tenant/tenants";
import { getDatabase } from "../../../../utils/db";
import { resolveMailConfig } from "../../../../utils/mailConfig";
import { sendSmtpMail } from "../../../../utils/mailer";
import { requirePublicSmtpHost } from "../../../../utils/smtpHost";
import { renderMail } from "../../../../utils/templates";

defineRouteMeta({
  openAPI: {
    tags: ["mail"],
    summary: "Send a transactional email for a tenant",
    description:
      "Uses the tenant SMTP settings when configured; otherwise falls back to the application SMTP.",
    operationId: "sendTenantMail",
    responses: {
      200: { description: "Message accepted by the transport" },
      502: { description: "The SMTP server rejected the message" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, sendMailRequestSchema.parse);
  const db = getDatabase(event);

  const { resolved, color } = await withTenant(db, input.tenant_id, async tx => ({
    resolved: await resolveMailConfig(tx, input.tenant_id, mailPurposeOf[input.template]),
    color: await findTenantPrimaryColor(tx, input.tenant_id),
  }));
  if (resolved.source === "tenant") await requirePublicSmtpHost(resolved.smtp.host);
  const rendered = renderMail(input.template, input.data, color);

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
    console.error("[notification] SMTP delivery failed", {
      tenantId: input.tenant_id,
      source: resolved.source,
      error: error instanceof Error
        ? error.message
        : String(error),
    });

    throw new HTTPError({
      status: 502,
      statusText: "MAIL_DELIVERY_FAILED",
      message: "The SMTP server rejected the message. Check the institution mail settings.",
    });
  }
});
