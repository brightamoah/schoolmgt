import type { SmtpConfig } from "../types/mail";

export type OutgoingMail = {
  to: string;
  subject: string;
  text: string;
  html: string;
  /** `content` is base64. */
  attachments?: { filename: string; content: string; mimeType: string }[];
};

type DeliveryResult = {
  delivered: boolean;
  transport: "smtp" | "log";
};

type WorkerMailerModule = typeof import("worker-mailer");

async function loadWorkerMailer(): Promise<WorkerMailerModule["WorkerMailer"] | null> {
  try {
    const module = await import("worker-mailer");
    return module.WorkerMailer;
  }
  catch (error) {
    if (import.meta.dev) {
      console.warn(
        "[notification] worker-mailer needs Cloudflare sockets; logging the message in Node dev.",
        error instanceof Error
          ? error.message
          : error,
      );
      return null;
    }

    throw error;
  }
}

export async function sendSmtpMail(config: SmtpConfig, mail: OutgoingMail): Promise<DeliveryResult> {
  const [result] = await sendSmtpMails(config, [mail]);
  if (result instanceof Error) throw result;
  return result!;
}

/** Sends several messages over one connection. One that is refused does not stop the others. */
export async function sendSmtpMails(
  config: SmtpConfig,
  mails: OutgoingMail[],
): Promise<(DeliveryResult | Error)[]> {
  const WorkerMailer = await loadWorkerMailer();

  if (!WorkerMailer) {
    return mails.map((mail) => {
      console.info(
        JSON.stringify({
          level: "info",
          message: "outbound mail (dev log transport)",
          to: mail.to,
          from: config.fromEmail,
          subject: mail.subject,
          text: mail.text,
          attachments: mail.attachments?.map(file => file.filename),
        }),
      );

      return { delivered: false, transport: "log" };
    });
  }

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
