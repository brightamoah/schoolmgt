import type { MailJob, MailMessage, queueMailRequestSchema } from "@athena/contracts";
import type { Database } from "@athena/database";
import type { R2Bucket } from "@cloudflare/workers-types";
import type { H3Event } from "nitro/h3";
import type { z } from "zod";
import type { NewMailMessage } from "../queries/notification/mailMessages";
import type { QueuedMessage } from "./deliveryRules";
import { mailPurposeOf } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { decryptSecret, encryptSecret } from "@athena/platform";
import {
  claimMailMessages,
  dropReplacedMail,
  insertMailMessages,
  markMailFailed,
  markMailSent,
} from "../queries/notification/mailMessages";
import { findTenantPrimaryColor } from "../queries/tenant/tenants";
import { getBindings } from "./bindings";
import { getDatabase } from "./db";
import { chunk, isShortLived, mailJobIds, nextRetry } from "./deliveryRules";
import { getMailKeyring } from "./keyring";
import { resolveMailConfig } from "./mailConfig";
import { createMailBuilder, mailSubject, storedMail } from "./mailContent";
import { sendSmtpMails } from "./mailer";
import { saveMailLogo } from "./mailLogo";
import { requirePublicSmtpHost } from "./smtpHost";

/** The words of an email are bound to their school, like its SMTP password. */
function messageContext(tenantId: string): string {
  return `notification.mail_messages:${tenantId}`;
}

function describeError(error: unknown): string {
  return (error instanceof Error
    ? error.message
    : String(error)).slice(0, 300);
}

/** Saves the emails first, then hands their ids to the queue: nothing is lost if the queue is down. */
export async function queueMail(event: H3Event, input: z.output<typeof queueMailRequestSchema>): Promise<number> {
  const { tenant_id: tenantId } = input;
  const db = getDatabase(event);
  const keyring = getMailKeyring();
  const logoKey = input.logo
    ? await saveMailLogo(event, tenantId, input.logo)
    : null;
  const values = await Promise.all(input.messages.map(async (message): Promise<NewMailMessage> => {
    const stored = storedMail(message, logoKey);
    const { ciphertext } = await encryptSecret(JSON.stringify(stored), {
      keyring,
      context: messageContext(tenantId),
    });
    return {
      tenantId,
      template: message.template,
      recipient: message.to,
      subject: mailSubject(message.template, stored),
      batchId: input.batch_id,
      dedupeKey: message.dedupe_key ?? null,
      dataCiphertext: ciphertext,
    };
  }));
  const messages = await withTenant(db, tenantId, async (tx) => {
    // Only the newest invitation link works, so an earlier email that still waits must not arrive later.
    await dropReplacedMail(tx, tenantId, "invitation", input.messages
      .filter(message => message.template === "invitation")
      .map(message => message.to));
    return insertMailMessages(tx, values);
  });
  await dispatchMail(event, [
    { tenantId, messages },
  ]);
  return messages.length;
}

/** Hands saved emails to the queue. Without one (development) or when it refuses, they are sent from here. */
export async function dispatchMail(event: H3Event, groups: { tenantId: string; messages: QueuedMessage[] }[]): Promise<void> {
  const jobs = groups.flatMap(({ tenantId, messages }) =>
    mailJobIds(messages).map((part): MailJob => ({ tenant_id: tenantId, ids: part })));
  if (jobs.length === 0) return;

  const queue = getBindings(event).MAIL_QUEUE;
  let refused = jobs;
  if (queue) {
    refused = [];
    for (const part of chunk(jobs, 100)) {
      try {
        await queue.sendBatch(part.map(body => ({ body })));
      }
      catch (error) {
        console.error("[notification] the queue refused messages", {
          jobs: part.length,
          error: describeError(error),
        });
        refused.push(...part);
      }
    }
  }
  if (refused.length > 0) void event.req.waitUntil?.(deliverHere(event, refused));
}

async function deliverHere(event: H3Event, jobs: MailJob[]): Promise<void> {
  const db = getDatabase(event);
  const files = getBindings(event).FILES;
  for (const job of jobs) {
    try {
      let wait = await deliverMail(db, files, job);
      // On Cloudflare the regular check picks up what is left; a request cannot wait that long.
      while (import.meta.dev && wait !== null) {
        const pause = wait * 1000;
        await new Promise(resolve => setTimeout(resolve, pause));
        wait = await deliverMail(db, files, job);
      }
    }
    catch (error) {
      console.error("[notification] delivery failed", {
        tenantId: job.tenant_id,
        error: describeError(error),
      });
    }
  }
}

/** Sends what is due and returns the seconds until the next try, or null when nothing is left to do. */
export async function deliverMail(db: Database, files: R2Bucket | undefined, { tenant_id: tenantId, ids }: MailJob): Promise<number | null> {
  const claimed = await withTenant(db, tenantId, tx => claimMailMessages(tx, tenantId, ids));
  if (claimed.length === 0) return null;

  const errors = new Map<string, string>();
  /** Printed instead of sent (development only). Trying again would change nothing. */
  const printed = new Set<string>();
  const sent: string[] = [];
  // Each kind of email can have its own sender, so its own connection.
  const purposes = [
    ...new Set(claimed.map(row => mailPurposeOf[row.template])),
  ];
  for (const purpose of purposes) {
    const rows = claimed.filter(row => mailPurposeOf[row.template] === purpose);
    try {
      const { resolved, color } = await withTenant(db, tenantId, async tx => ({
        resolved: await resolveMailConfig(tx, tenantId, purpose),
        color: await findTenantPrimaryColor(tx, tenantId),
      }));
      if (resolved.source === "tenant") await requirePublicSmtpHost(resolved.smtp.host);
      const keyring = getMailKeyring();
      const build = createMailBuilder(files, tenantId, color);
      const mails = await Promise.all(rows.map(async (row) => {
        const stored: unknown = JSON.parse(await decryptSecret(row.dataCiphertext ?? "", {
          keyring,
          context: messageContext(tenantId),
        }));
        return {
          to: row.recipient,
          ...await build(row.template, stored),
        };
      }));
      const results = await sendSmtpMails(resolved.smtp, mails);
      results.forEach((result, index) => {
        const { id } = rows[index]!;
        if (result instanceof Error) {
          errors.set(id, describeError(result));
        }
        else if (result.delivered) {
          sent.push(id);
        }
        else {
          errors.set(id, result.reason);
          printed.add(id);
        }
      });
    }
    catch (error) {
      for (const row of rows) errors.set(row.id, describeError(error));
    }
  }

  const now = new Date();
  const waits: number[] = [];
  await withTenant(db, tenantId, async (tx) => {
    await markMailSent(tx, tenantId, sent);
    for (const row of claimed) {
      const lastError = errors.get(row.id);
      if (lastError === undefined) continue;
      const attempts = row.attempts + 1;
      const wait = printed.has(row.id)
        ? null
        : nextRetry({ ...row, attempts }, now);
      if (wait !== null) waits.push(wait);
      await markMailFailed(tx, tenantId, row.id, {
        attempts,
        lastError,
        // A little early, so the queue's own clock never arrives before it.
        retryInSeconds: wait === null
          ? null
          : wait - 5,
        forgetData: wait === null && isShortLived(row.template),
      });
    }
  });
  const refused = [...errors].filter(([id]) => !printed.has(id));
  if (refused.length > 0) {
    console.error("[notification] emails were refused", {
      tenantId,
      refused: refused.length,
      error: refused[0]?.[1],
    });
  }
  return waits.length > 0
    ? Math.max(...waits)
    : null;
}

type MessageRow = Omit<Awaited<ReturnType<typeof claimMailMessages>>[number], "dataCiphertext">;

export function toMailMessage(row: MessageRow): MailMessage {
  return {
    id: row.id,
    template: row.template,
    recipient: row.recipient,
    subject: row.subject,
    status: row.status,
    attempts: row.attempts,
    last_error: row.lastError,
    can_retry: row.status === "failed" && !isShortLived(row.template),
    created_at: row.createdAt.toISOString(),
    sent_at: row.sentAt?.toISOString() ?? null,
  };
}
