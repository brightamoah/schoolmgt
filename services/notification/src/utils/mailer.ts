import type { SmtpConfig } from "../types/mail";
import { whyNotSentInDev } from "./deliveryRules";

export type OutgoingMail = {
  to: string;
  subject: string;
  text: string;
  html: string;
  /** `content` is base64. */
  attachments?: { filename: string; content: string; mimeType: string }[];
};

type DeliveryResult
  = | { delivered: true; transport: "smtp" }
  /** Development only: printed in the terminal instead. */
    | { delivered: false; transport: "log"; reason: string };

function printMail(config: SmtpConfig, mail: OutgoingMail, reason: string): void {
  console.info(
    JSON.stringify({
      level: "info",
      message: "outbound mail (dev log transport)",
      reason,
      to: mail.to,
      from: config.fromEmail,
      subject: mail.subject,
      text: mail.text,
      attachments: mail.attachments?.map(file => file.filename),
    }),
  );
}

export async function sendSmtpMail(config: SmtpConfig, mail: OutgoingMail): Promise<DeliveryResult> {
  const [result] = await sendSmtpMails(config, [mail]);
  if (result instanceof Error) throw result;
  return result!;
}

/** Sends several messages. One that is refused does not stop the others. */
export async function sendSmtpMails(
  config: SmtpConfig,
  mails: OutgoingMail[],
): Promise<(DeliveryResult | Error)[]> {
  if (!import.meta.dev) return sendOverSmtp(config, mails);

  const reasons = mails.map(mail => whyNotSentInDev(config.host, mail.to));
  const real = mails.filter((_, index) => reasons[index] === null);
  const sent = real.length > 0
    ? await sendOverSmtp(config, real)
    : [];
  return mails.map((mail, index) => {
    const reason = reasons[index] ?? null;
    if (reason === null) return sent.shift()!;
    printMail(config, mail, reason);
    return { delivered: false, transport: "log", reason };
  });
}

/** All over one connection. */
async function sendOverSmtp(config: SmtpConfig, mails: OutgoingMail[]): Promise<(DeliveryResult | Error)[]> {
  // Loaded late: in development `src/dev/bindings.ts` first provides the sockets it needs.
  const { WorkerMailer } = await import("worker-mailer");
  const mailer = await WorkerMailer.connect({
    host: config.host,
    port: config.port,
    secure: config.secure,
    startTls: !config.secure,
    credentials: {
      username: config.username,
      password: config.password,
    },
    authType: "plain",
    socketTimeoutMs: 20_000,
    responseTimeoutMs: 20_000,
  });

  const results: (DeliveryResult | Error)[] = [];
  try {
    for (const mail of mails) {
      try {
        await mailer.send({
          from: { name: config.fromName, email: config.fromEmail },
          to: { email: mail.to },
          subject: mail.subject,
          text: mail.text,
          html: mail.html,
          ...(mail.attachments
            ? { attachments: mail.attachments }
            : {}),
          ...(config.replyTo
            ? {
                reply: { email: config.replyTo },
              }
            : {}),
        });
        results.push({ delivered: true, transport: "smtp" });
      }
      catch (error) {
        results.push(error instanceof Error
          ? error
          : new Error(String(error)));
      }
    }
  }
  finally {
    await mailer.close();
  }

  return results;
}
