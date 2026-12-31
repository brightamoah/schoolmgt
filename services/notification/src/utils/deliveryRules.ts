import type { MailTemplate } from "@athena/contracts";
import { MAIL_BATCH } from "@athena/contracts";

/** Seconds to wait after each failed try. When they run out, the email has failed. */
const RETRY_DELAYS = [
  60,
  5 * 60,
  20 * 60,
  60 * 60,
  3 * 60 * 60,
];
/** Emails that make no sense later: their link runs out, or they are about something that just happened. */
const SHORT_LIVED = new Set<MailTemplate>([
  "verify_email",
  "complete_signup",
  "account_exists",
  "reset_password",
  "password_changed",
]);
const SHORT_LIFE_SECONDS = 60 * 60;

export function isShortLived(template: MailTemplate): boolean {
  return SHORT_LIVED.has(template);
}

/** Seconds until the next try, or null when it should not be tried again. `attempts` counts the one that just failed. */
export function nextRetry(
  message: { template: MailTemplate; attempts: number; createdAt: Date },
  now: Date,
): number | null {
  const delay = RETRY_DELAYS[message.attempts - 1];
  if (delay === undefined) return null;
  const age = (now.getTime() - message.createdAt.getTime()) / 1000;
  return isShortLived(message.template) && age + delay > SHORT_LIFE_SECONDS
    ? null
    : delay;
}

/** Names that can never receive mail (RFC 2606), as in the examples and the sample data. */
export function isReservedName(name: string): boolean {
  return /(?:^|\.)(?:localhost|test|invalid|example|example\.(?:com|net|org))$/i.test(name);
}

/**
 * Why `pnpm dev` does not really send an email, or null when it does: that takes a real mail server and a real
 * address. A mail catcher on this computer (`localhost`) counts as real.
 */
export function whyNotSentInDev(host: string, recipient: string): string | null {
  if (host !== "localhost" && isReservedName(host)) {
    return "Not sent: this development server has no mail server. Set NITRO_DEFAULT_SMTP_* in "
      + "services/notification/.env. The email is printed in the terminal.";
  }
  return isReservedName(recipient.split("@").at(-1) ?? "")
    ? "Not sent: this is a made-up address. The email is printed in the terminal."
    : null;
}

/** Drawing PDFs takes processor time, and a job only gets a little of it. */
const DOCUMENTS_PER_JOB = 2;
const WITH_PDF = new Set<MailTemplate>(["invoice", "receipt"]);
export type QueuedMessage = { id: string; template: MailTemplate };

/** Shares emails out over jobs: a job sends all of its emails over one connection. */
export function mailJobIds(messages: QueuedMessage[]): string[][] {
  const ids = (withPdf: boolean) => messages
    .filter(message => WITH_PDF.has(message.template) === withPdf)
    .map(message => message.id);
  return [
    ...chunk(ids(false), MAIL_BATCH),
    ...chunk(ids(true), DOCUMENTS_PER_JOB),
  ];
}

export function chunk<T>(items: T[], size: number): T[][] {
  return Array.from({
    length: Math.ceil(items.length / size),
  }, (_, index) => items.slice(index * size, (index + 1) * size));
}
