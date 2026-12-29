import type { MailTemplate, ThemePrimaryColor } from "@athena/contracts";
import type { PageOptions } from "./emailLayout";
import { emailColors } from "./emailColors";
import { escapeHtml, layout } from "./emailLayout";

export type RenderedMail = {
  subject: string;
  text: string;
  html: string;
};

type TemplateData = Record<string, string>;

function value(data: TemplateData, key: string, fallback: string): string {
  const candidate = data[key]?.trim();
  return candidate && candidate.length > 0
    ? candidate
    : fallback;
}

/** `color` is the school's primary colour; `brand` is the application's own. */
export function renderMail(template: Exclude<MailTemplate, "invoice">, data: TemplateData, color: ThemePrimaryColor): RenderedMail {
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
      const heading = value(data, "heading", `News from ${tenantName}`);
      const footnote = value(data, "footnote", `You receive this because ${tenantName} has you as a guardian.`);
      return {
        // One line only: a line break would end the header.
        subject: value(data, "subject", heading).replace(/\s+/g, " "),
        text: [
          `Hello ${recipient},`,
          "",
          message,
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
                 <p style="margin:0;white-space:pre-line">${escapeHtml(message)}</p>`,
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
