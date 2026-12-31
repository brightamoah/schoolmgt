import { sql } from "drizzle-orm";
import { index, pgPolicy, uniqueIndex } from "drizzle-orm/pg-core";
import { tenantIsolationPolicy } from "../shared/tenantIsolation";
import { notificationSchema } from "./mail";

/** `queued` also covers a message that waits for its next try. */
export const mailMessageStatusEnum = notificationSchema.enum("mail_message_status", [
  "queued",
  "sending",
  "sent",
  "failed",
]);

/** Mirrors `mailTemplateSchema` in contracts. */
export const mailTemplateEnum = notificationSchema.enum("mail_template", [
  "verify_email",
  "complete_signup",
  "account_exists",
  "reset_password",
  "password_changed",
  "invitation",
  "application_received",
  "application_update",
  "notice",
  "invoice",
  "receipt",
  "mail_test",
]);

/** Emails of a school: waiting, sent and failed. Queue messages carry only the ids of these rows. */
export const mailMessages = notificationSchema.table(
  "mail_messages",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    template: mailTemplateEnum().notNull(),
    recipient: t.text().notNull(),
    subject: t.text().notNull(),
    /** What the messages were sent for together, such as an announcement's id. */
    batchId: t.uuid(),
    /** The same key is never queued twice for a school. */
    dedupeKey: t.text(),
    status: mailMessageStatusEnum().notNull().default("queued"),
    attempts: t.integer().notNull().default(0),
    /** The words and links, encrypted. Removed once the email is sent, because links can open an account. */
    dataCiphertext: t.text(),
    lastError: t.text(),
    nextAttemptAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    claimedAt: t.timestamp({ withTimezone: true }),
    sentAt: t.timestamp({ withTimezone: true }),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  table => [
    uniqueIndex("notification_mail_messages_dedupe_unique").on(table.tenantId, table.dedupeKey),
    index("notification_mail_messages_list_idx").on(table.tenantId, table.createdAt),
    index("notification_mail_messages_batch_idx").on(table.tenantId, table.batchId),
    index("notification_mail_messages_created_idx").on(table.createdAt),
    index("notification_mail_messages_waiting_idx")
      .on(table.nextAttemptAt)
      .where(sql`status in ('queued', 'sending')`),
    tenantIsolationPolicy(table.tenantId),
    pgPolicy("mail_worker", {
      as: "permissive",
      for: "all",
      using: sql`current_setting('app.mail_worker', true) = 'on'`,
      withCheck: sql`current_setting('app.mail_worker', true) = 'on'`,
    }),
  ],
);

export type MailMessageRow = typeof mailMessages.$inferSelect;
