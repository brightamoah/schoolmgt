import type { MailTemplate, ThemePrimaryColor } from "@athena/contracts";
import type { EmailColors } from "./emailColors";
import { emailColors } from "./emailColors";

type RenderedMail = {
  subject: string;
  text: string;
  html: string;
};

type TemplateData = Record<string, string>;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function value(data: TemplateData, key: string, fallback: string): string {
  const candidate = data[key]?.trim();
  return candidate && candidate.length > 0
    ? candidate
    : fallback;
}

/** `label<tab>value` per line, as a table in the email's own words. */
function readPairs(text: string): [string, string][] {
  return text.split("\n").filter(Boolean).map((line) => {
    const [label = "", ...rest] = line.split("\t");
    return [
      label,
      rest.join(" "),
    ];
  });
}

function pairTable(rows: [string, string][], totals: [string, string][]): string {
  if (rows.length + totals.length === 0) return "";
  const row = ([label, text]: [string, string], isTotal: boolean) => {
    const weight = isTotal
      ? "font-weight:600;color:#1f2328"
      : "color:#57606a";
    return `<tr><td style="padding:8px 12px 8px 0;border-top:1px solid #d8dee4;${weight}">${escapeHtml(label)}</td>`
      + `<td align="right" style="padding:8px 0;border-top:1px solid #d8dee4;white-space:nowrap;${isTotal
        ? "font-weight:600"
        : ""}">${escapeHtml(text)}</td></tr>`;
  };
  return `<table width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0 0;font-size:14px;line-height:1.5;border-bottom:1px solid #d8dee4">${
    rows.map(item => row(item, false)).join("")}${totals.map(item => row(item, true)).join("")}</table>`;
}

interface PageOptions {
  tenantName: string;
  heading: string;
  body: string;
  actionLabel?: string;
  actionUrl?: string;
  footnote: string;
}

function layout(options: PageOptions, colors: EmailColors): string {
  const tenant = escapeHtml(options.tenantName);
  const action
    = options.actionUrl && options.actionLabel
      ? `<p style="margin:28px 0"><a href="${escapeHtml(options.actionUrl)}" style="background:${colors.button};color:${colors.buttonText};padding:12px 20px;border-radius:6px;text-decoration:none;font-weight:600;display:inline-block">${escapeHtml(options.actionLabel)}</a></p>
         <p style="font-size:13px;color:#57606a;margin:0 0 8px">If the button does not work, copy this link into your browser:</p>
         <p style="font-size:13px;word-break:break-all;margin:0"><a href="${escapeHtml(options.actionUrl)}" style="color:${colors.link}">${escapeHtml(options.actionUrl)}</a></p>`
      : "";

  return `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:0;background:#f6f8fa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1f2328">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #d8dee4;border-radius:8px">
            <tr>
              <td style="padding:28px 32px">
                <p style="font-size:13px;letter-spacing:0.04em;text-transform:uppercase;color:#57606a;margin:0 0 20px">${tenant}</p>
                <h1 style="font-size:22px;line-height:1.3;margin:0 0 16px">${escapeHtml(options.heading)}</h1>
                <div style="font-size:15px;line-height:1.6">${options.body}</div>
                ${action}
                <p style="font-size:13px;line-height:1.6;color:#57606a;margin:24px 0 0;border-top:1px solid #d8dee4;padding-top:16px">${options.footnote}</p>
              </td>
            </tr>
          </table>
          <p style="font-size:12px;color:#8b949e;margin:16px 0 0">${tenant === "Athena"
            ? "Sent by Athena."
            : `Sent by Athena for ${tenant}.`}</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

/** `color` is the school's primary colour; `brand` is the application's own. */
export function renderMail(template: MailTemplate, data: TemplateData, color: ThemePrimaryColor): RenderedMail {
  const colors = emailColors[color];
  const page = (options: PageOptions) => layout(options, colors);
  const tenantName = value(data, "tenant_name", "Athena");
  const recipient = value(data, "name", "there");
  const actionUrl = value(data, "action_url", "");
  const expiresIn = value(data, "expires_in", "24 hours");
  const resetUrl = value(data, "reset_url", "");

  switch (template) {
    case "verify_email":
      return {
        subject: `Verify your email for ${tenantName}`,
        text: [
          `Hello ${recipient},`,
          "",
          `Confirm your email address to finish setting up your ${tenantName} account.`,
          "",
          actionUrl,
          "",
          `This link expires in ${expiresIn}. If you did not create an account, you can ignore this email.`,
        ].join("\n"),
        html: page({
          tenantName,
          heading: "Verify your email address",
          body: `<p style="margin:0 0 12px">Hello ${escapeHtml(recipient)},</p>
                 <p style="margin:0">Confirm your email address to finish setting up your ${escapeHtml(tenantName)} account.</p>`,
          actionLabel: "Verify email",
          actionUrl,
          footnote: `This link expires in ${escapeHtml(expiresIn)}. If you did not create an account, you can ignore this email.`,
        }),
      };

    case "complete_signup":
      return {
        subject: `Finish setting up your ${tenantName} account`,
        text: [
          `Hello ${recipient},`,
          "",
          `Someone asked to create a ${tenantName} account with this email address, which already has an account waiting for verification.`,
          "Use the link below to choose your password and finish setting up the account.",
          "",
          actionUrl,
          "",
          `This link expires in ${expiresIn}. If you did not ask for this, you can ignore this email; nothing will change.`,
        ].join("\n"),
        html: page({
          tenantName,
          heading: "Finish setting up your account",
          body: `<p style="margin:0 0 12px">Hello ${escapeHtml(recipient)},</p>
                 <p style="margin:0">Someone asked to create a ${escapeHtml(tenantName)} account with this email address. Choose your password to finish setting it up.</p>`,
          actionLabel: "Choose password",
          actionUrl,
          footnote: `This link expires in ${escapeHtml(expiresIn)}. If you did not ask for this, you can ignore this email; nothing will change.`,
        }),
      };

    case "account_exists":
      return {
        subject: `You already have a ${tenantName} account`,
        text: [
          `Hello ${recipient},`,
          "",
          `Someone tried to create a ${tenantName} account with this email address, but you already have one.`,
          "",
          `Sign in: ${actionUrl}`,
          `Forgot your password? ${resetUrl}`,
          "",
          "If this was not you, you can ignore this email; your account has not changed.",
        ].join("\n"),
        html: page({
          tenantName,
          heading: "You already have an account",
          body: `<p style="margin:0 0 12px">Hello ${escapeHtml(recipient)},</p>
                 <p style="margin:0 0 12px">Someone tried to create a ${escapeHtml(tenantName)} account with this email address, but you already have one.</p>
                 <p style="margin:0">Forgot your password? <a href="${escapeHtml(resetUrl)}" style="color:${colors.link}">Reset it here</a>.</p>`,
          actionLabel: "Sign in",
          actionUrl,
          footnote: "If this was not you, you can ignore this email; your account has not changed.",
        }),
      };

    case "reset_password":
      return {
        subject: `Reset your ${tenantName} password`,
        text: [
          `Hello ${recipient},`,
          "",
          `Use the link below to choose a new password for your ${tenantName} account.`,
          "",
          actionUrl,
          "",
          `This link expires in ${expiresIn}. If you did not request a password reset, you can ignore this email; your password will not change.`,
        ].join("\n"),
        html: page({
          tenantName,
          heading: "Reset your password",
          body: `<p style="margin:0 0 12px">Hello ${escapeHtml(recipient)},</p>
                 <p style="margin:0">Use the button below to choose a new password for your ${escapeHtml(tenantName)} account.</p>`,
          actionLabel: "Reset password",
          actionUrl,
          footnote: `This link expires in ${escapeHtml(expiresIn)}. If you did not request a password reset, you can ignore this email; your password will not change.`,
        }),
      };

    case "password_changed":
      return {
        subject: `Your ${tenantName} password was changed`,
        text: [
          `Hello ${recipient},`,
          "",
          `The password for your ${tenantName} account was just changed, and every other active session was signed out.`,
          "",
          "If you made this change, no further action is needed. If you did not, reset your password immediately and contact your institution administrator.",
        ].join("\n"),
        html: page({
          tenantName,
          heading: "Your password was changed",
          body: `<p style="margin:0 0 12px">Hello ${escapeHtml(recipient)},</p>
                 <p style="margin:0 0 12px">The password for your ${escapeHtml(tenantName)} account was just changed, and every other active session was signed out.</p>
                 <p style="margin:0">If you made this change, no further action is needed. If you did not, reset your password immediately and contact your institution administrator.</p>`,
          footnote: "This is an automated security notification.",
        }),
      };

    case "invitation": {
      const inviter = value(data, "inviter_name", "");
      const invitedBy = inviter
        ? `${inviter} invited you`
        : "You have been invited";

      return {
        subject: `You're invited to join ${tenantName} on Athena`,
        text: [
          `Hello ${recipient},`,
          "",
          `${invitedBy} to join ${tenantName} on Athena.`,
          "Use the link below to accept the invitation and set up your access.",
          "",
          actionUrl,
          "",
          `This link expires in ${expiresIn}. If you were not expecting this invitation, you can ignore this email.`,
        ].join("\n"),
        html: page({
          tenantName,
          heading: `Join ${tenantName}`,
          body: `<p style="margin:0 0 12px">Hello ${escapeHtml(recipient)},</p>
                 <p style="margin:0">${escapeHtml(invitedBy)} to join ${escapeHtml(tenantName)} on Athena. Accept the invitation to set up your access.</p>`,
          actionLabel: "Accept invitation",
          actionUrl,
          footnote: `This link expires in ${escapeHtml(expiresIn)}. If you were not expecting this invitation, you can ignore this email.`,
        }),
      };
    }

    case "application_received":
      return {
        subject: `Application received: ${value(data, "reference", "")}`,
        text: [
          `Hello ${recipient},`,
          "",
          `${tenantName} received the application for ${value(data, "learner_name", "your child")}. The reference is ${value(data, "reference", "")}.`,
          "Use your private link to follow it and to answer an offer. Do not share the link.",
          "",
          actionUrl,
        ].join("\n"),
        html: page({
          tenantName,
          heading: "We received your application",
          body: `<p style="margin:0 0 12px">Hello ${escapeHtml(recipient)},</p>
                 <p style="margin:0 0 12px">${escapeHtml(tenantName)} received the application for ${escapeHtml(value(data, "learner_name", "your child"))}.</p>
                 <p style="margin:0">Reference: <strong>${escapeHtml(value(data, "reference", ""))}</strong></p>`,
          actionLabel: "Follow the application",
          actionUrl,
          footnote: "This link is private to you. Anyone who has it can see and answer the application.",
        }),
      };

    case "application_update": {
      const status = value(data, "status_text", "There is news about the application.");
      const message = value(data, "message", "");
      return {
        subject: `Update on application ${value(data, "reference", "")}`,
        text: [
          `Hello ${recipient},`,
          "",
          `${value(data, "learner_name", "Your child")}: ${status}`,
          ...(message
            ? [
                "",
                message,
              ]
            : []),
          "",
          actionUrl,
        ].join("\n"),
        html: page({
          tenantName,
          heading: "News about your application",
          body: `<p style="margin:0 0 12px">Hello ${escapeHtml(recipient)},</p>
                 <p style="margin:0 0 12px"><strong>${escapeHtml(value(data, "learner_name", "Your child"))}</strong>: ${escapeHtml(status)}</p>
                 ${message
                    ? `<p style="margin:0;white-space:pre-line">${escapeHtml(message)}</p>`
                    : ""}`,
          actionLabel: "Open the application",
          actionUrl,
          footnote: "This link is private to you. Anyone who has it can see and answer the application.",
        }),
      };
    }

    case "notice": {
      const message = value(data, "message", "");
      const rows = readPairs(value(data, "rows", ""));
      const totals = readPairs(value(data, "totals", ""));
      const heading = value(data, "heading", `News from ${tenantName}`);
      const footnote = value(data, "footnote", `You receive this because ${tenantName} has you as a guardian.`);
      return {
        // One line only: a line break would end the header.
        subject: value(data, "subject", heading).replace(/\s+/g, " "),
        text: [
          `Hello ${recipient},`,
          "",
          message,
          ...(rows.length + totals.length > 0
            ? [
                "",
                ...[
                  ...rows,
                  ...totals,
                ].map(([label, text]) => `${label}: ${text}`),
              ]
            : []),
          ...(actionUrl
            ? ["", actionUrl]
            : []),
          "",
          footnote,
        ].join("\n"),
        html: page({
          tenantName,
          heading,
          body: `<p style="margin:0 0 12px">Hello ${escapeHtml(recipient)},</p>
                 <p style="margin:0;white-space:pre-line">${escapeHtml(message)}</p>
                 ${pairTable(rows, totals)}`,
          actionLabel: value(data, "action_label", "Open Athena"),
          actionUrl,
          footnote: escapeHtml(footnote),
        }),
      };
    }

    case "mail_test":
      return {
        subject: `SMTP test for ${tenantName}`,
        text: [
          `This is a test message for ${tenantName}.`,
          "",
          "If you received it, the SMTP settings are working and Athena will use this server for this institution’s mail.",
        ].join("\n"),
        html: page({
          tenantName,
          heading: "SMTP test successful",
          body: `<p style="margin:0 0 12px">This is a test message for ${escapeHtml(tenantName)}.</p>
                 <p style="margin:0">If you received it, the SMTP settings are working and Athena will use this server for this institution’s mail.</p>`,
          footnote: "You can change or disable these settings in the institution admin portal.",
        }),
      };
  }
}
