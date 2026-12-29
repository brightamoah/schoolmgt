import type { EmailColors } from "./emailColors";

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface PageOptions {
  tenantName: string;
  heading: string;
  /** Under the heading, such as the class of a learner. HTML. */
  subheading?: string;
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
  <body style="margin:0;padding:0;background:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1f2328">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr>
        <td align="center" style="padding:32px 20px">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;text-align:left">
            <tr>
              <td style="border-bottom:3px solid ${colors.button};padding:0 0 16px;font-size:20px;line-height:1.3;font-weight:700">${tenant}</td>
            </tr>
            <tr>
              <td style="padding:28px 0 0">
                <h1 style="font-size:24px;line-height:1.3;font-weight:700;margin:0">${escapeHtml(options.heading)}</h1>
                ${options.subheading
                  ? `<p style="font-size:15px;line-height:1.6;color:#57606a;margin:6px 0 0">${options.subheading}</p>`
                  : ""}
                <div style="font-size:15px;line-height:1.6;margin:20px 0 0">${options.body}</div>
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
