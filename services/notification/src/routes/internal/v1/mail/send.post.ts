import { sendMailRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { createError, defineEventHandler, readValidatedBody } from "h3";
import { defineRouteMeta } from "nitropack/runtime";
import { getDatabase } from "../../../../utils/db";
import { resolveMailConfig } from "../../../../utils/mailConfig";
import { sendSmtpMail } from "../../../../utils/mailer";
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

export default defineEventHandler(async (event) => {
  const input = await readValidatedBody(event, sendMailRequestSchema.parse);
  const db = getDatabase(event);

  const resolved = await withTenant(db, input.tenant_id, tx =>
    resolveMailConfig(event, tx, input.tenant_id));
  const rendered = renderMail(input.template, input.data);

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

    throw createError({
      statusCode: 502,
      statusMessage: "MAIL_DELIVERY_FAILED",
      message: "The SMTP server rejected the message. Check the institution mail settings.",
    });
  }
});
