import type { EmailColors } from "./emailColors";

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Fonts every mail program has. Outlook forgets the font inside tables, so tables repeat it. */
export const FONT = "font-family:Arial,Calibri,Tahoma,sans-serif";

/** The first line of every email, with the name in bold. */
export function greetingHtml(recipient: string): string {
  const name = recipient.trim();
  return `<p style="margin:0 0 12px">Hello ${name && name !== "there"
    ? `<strong>${escapeHtml(name)}</strong>`
    : "there"},</p>`;
}

export interface PageOptions {
  tenantName: string;
  /** Left out when the email starts with its greeting. */
  heading?: string;
  body: string;
  actionLabel?: string;
  actionUrl?: string;
  /** HTML. */
  footnote: string;
  /** How to reach the school, one line each. */
  contact?: string[];
}

/** One plain white page: the school's name on top, a line in its colour, then the message. No boxes. */
export function layout(options: PageOptions, colors: EmailColors): string {
  const tenant = escapeHtml(options.tenantName);
  const action = options.actionUrl && options.actionLabel
    ? `<p style="margin:28px 0 20px"><a href="${escapeHtml(options.actionUrl)}" style="background:${colors.button};color:${colors.buttonText};padding:12px 20px;border-radius:6px;text-decoration:none;font-weight:600;display:inline-block">${escapeHtml(options.actionLabel)}</a></p>
              <p style="font-size:13px;line-height:1.6;color:#57606a;margin:0">If the button does not work, copy this link into your browser:<br><a href="${escapeHtml(options.actionUrl)}" style="color:${colors.link};word-break:break-all">${escapeHtml(options.actionUrl)}</a></p>`
    : "";
  const contact = (options.contact ?? []).map(line => `${escapeHtml(line)}<br>`).join("");

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta name="color-scheme" content="light">
  </head>
  <body style="margin:0;padding:0;background:#ffffff;${FONT};color:#1f2328">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="${FONT}">
      <tr>
        <td align="center" style="padding:32px 20px">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;text-align:left;${FONT}">
            <tr>
              <td style="border-bottom:3px solid ${colors.button};padding:0 0 16px;font-size:20px;line-height:1.3;font-weight:700">${tenant}</td>
            </tr>
            <tr>
              <td style="padding:28px 0 0">
                ${options.heading
                  ? `<h1 style="font-size:24px;line-height:1.3;font-weight:700;margin:0 0 20px">${escapeHtml(options.heading)}</h1>`
                  : ""}
                <div style="font-size:15px;line-height:1.6;margin:0">${options.body}</div>
                ${action}
              </td>
            </tr>
            <tr>
              <td style="padding:32px 0 0">
                <p style="font-size:13px;line-height:1.6;color:#57606a;margin:0;border-top:1px solid #d8dee4;padding:16px 0 0">${options.footnote}</p>
                <p style="font-size:13px;line-height:1.6;color:#57606a;margin:12px 0 0">${contact}${tenant === "Athena"
                  ? "Sent by Athena."
                  : `Sent by Athena for ${tenant}.`}</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

const CELL = "border-top:1px solid #d8dee4;padding:9px 0";

/** One line of a summary: what it is, and its value. */
export function factRow(label: string, value: string, color = "#1f2328"): string {
  return `<tr><td style="${CELL};color:#57606a">${escapeHtml(label)}</td>`
    + `<td align="right" style="${CELL} 9px 16px;font-weight:700;color:${color}">${escapeHtml(value)}</td></tr>`;
}

export function factTable(rows: string[]): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="${FONT};font-size:15px;line-height:1.5;border-collapse:collapse">${rows.join("")}</table>`;
}

export function paragraphHtml(text: string, margin: string): string {
  return `<p style="margin:${margin};white-space:pre-line">${escapeHtml(text)}</p>`;
}
